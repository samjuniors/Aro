import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'

export type PreflightFailureCode =
  | 'broken-venv'
  | 'import-failed'
  | 'missing-interpreter'
  | 'probe-timeout'

export interface VenvPreflightOk {
  ok: true
  kind: 'system-python' | 'venv-valid'
  pythonPath: string
  pyvenvCfgPath?: string
  homePath?: string
}

export interface VenvPreflightBroken {
  ok: false
  code: 'broken-venv' | 'missing-interpreter'
  pythonPath: string
  pyvenvCfgPath?: string
  staleHomePath?: string
  message: string
  recoveryHint: string
}

export type VenvPreflightResult = VenvPreflightOk | VenvPreflightBroken

export function isVenvPreflightBroken(result: VenvPreflightResult): result is VenvPreflightBroken {
  return result.ok === false
}

export interface InspectVenvOptions {
  isWindows?: boolean
  fileExists?: (target: string) => boolean
  dirExists?: (target: string) => boolean
  readFile?: (target: string) => string
}

function defaultFileExists(target: string): boolean {
  try {
    return statSync(target).isFile()
  } catch {
    return false
  }
}

function defaultDirExists(target: string): boolean {
  try {
    return statSync(target).isDirectory()
  } catch {
    return false
  }
}

function defaultReadFile(target: string): string {
  return readFileSync(target, 'utf8')
}

export function parsePyvenvCfgHome(content: string): string | null {
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim()

    if (!trimmed || trimmed.startsWith('#')) {
      continue
    }

    const match = /^home\s*=\s*(.+)$/i.exec(trimmed)

    if (match?.[1]) {
      return match[1].trim()
    }
  }

  return null
}

/**
 * Inspect a Python interpreter path before spawning.
 *
 * Detects broken virtual environments whose adjacent `pyvenv.cfg` points to a
 * missing or relocated `home` directory (for example, a checkout copied or
 * opened under another Windows user profile where `uv` trampolines fail with
 * opaque `os error 2` messages).
 */
export function inspectVenvPyvenvCfg(
  pythonPath: string,
  options: InspectVenvOptions = {}
): VenvPreflightResult {
  const isWindows = options.isWindows ?? process.platform === 'win32'
  const pathMod = isWindows ? path.win32 : path.posix
  const fileExists = options.fileExists ?? defaultFileExists
  const dirExists = options.dirExists ?? defaultDirExists
  const readFile = options.readFile ?? defaultReadFile

  if (!pythonPath || !fileExists(pythonPath)) {
    return {
      ok: false,
      code: 'missing-interpreter',
      pythonPath,
      message: `Python interpreter not found at ${pythonPath || '(empty path)'}.`,
      recoveryHint: 'Rebuild the local virtual environment or run Repair install.'
    }
  }

  const binDir = pathMod.dirname(pythonPath)
  const venvRoot = pathMod.dirname(binDir)
  const pyvenvCfgPath = pathMod.join(venvRoot, 'pyvenv.cfg')

  if (!fileExists(pyvenvCfgPath)) {
    return { ok: true, kind: 'system-python', pythonPath }
  }

  let cfgText: string

  try {
    cfgText = readFile(pyvenvCfgPath)
  } catch {
    return {
      ok: false,
      code: 'broken-venv',
      pythonPath,
      pyvenvCfgPath,
      message: `Virtual environment configuration at ${pyvenvCfgPath} could not be read.`,
      recoveryHint: 'Back up the broken virtual environment and recreate it under the current user account.'
    }
  }

  const homePath = parsePyvenvCfgHome(cfgText)

  if (!homePath) {
    return {
      ok: false,
      code: 'broken-venv',
      pythonPath,
      pyvenvCfgPath,
      message: `Broken virtual environment: ${pyvenvCfgPath} is missing a valid "home =" entry.`,
      recoveryHint: 'Back up the virtual environment and rebuild it with uv or Python under the current user account.'
    }
  }

  const resolvedHomePath = pathMod.isAbsolute(homePath) ? homePath : pathMod.resolve(venvRoot, homePath)

  const baseCandidates = isWindows
    ? [pathMod.join(resolvedHomePath, 'python.exe')]
    : [pathMod.join(resolvedHomePath, 'python3'), pathMod.join(resolvedHomePath, 'python')]

  const homeValid = dirExists(resolvedHomePath) && baseCandidates.some(candidate => fileExists(candidate))

  if (!homeValid) {
    return {
      ok: false,
      code: 'broken-venv',
      pythonPath,
      pyvenvCfgPath,
      staleHomePath: homePath,
      message:
        `Broken virtual environment: ${pyvenvCfgPath} points to missing Python home "${homePath}". ` +
        'The environment was likely created under another user profile or moved.',
      recoveryHint:
        'Back up the existing .venv, rebuild it with the current account Python/uv runtime, then click Retry.'
    }
  }

  return {
    ok: true,
    kind: 'venv-valid',
    pythonPath,
    pyvenvCfgPath,
    homePath
  }
}

export class StartupPreflightError extends Error {
  readonly code: PreflightFailureCode
  readonly retryable: boolean
  readonly recoveryHint: string
  readonly staleHomePath?: string

  constructor(params: {
    code: PreflightFailureCode
    message: string
    retryable: boolean
    recoveryHint: string
    staleHomePath?: string
  }) {
    super(params.message)
    this.name = 'StartupPreflightError'
    this.code = params.code
    this.retryable = params.retryable
    this.recoveryHint = params.recoveryHint
    this.staleHomePath = params.staleHomePath
  }
}

export interface StartupPreflightOutcome {
  ok: true
  venv: VenvPreflightOk
}

export interface RunStartupPreflightOptions extends InspectVenvOptions {
  cwd?: string
  env?: NodeJS.ProcessEnv
  probeImports?: (pythonPath: string, opts: { cwd?: string; env?: NodeJS.ProcessEnv }) => Promise<boolean>
}

export async function runStartupPreflight(
  pythonPath: string,
  options: RunStartupPreflightOptions = {}
): Promise<StartupPreflightOutcome> {
  const venv = inspectVenvPyvenvCfg(pythonPath, options)

  if (isVenvPreflightBroken(venv)) {
    throw new StartupPreflightError({
      code: venv.code,
      message: `${venv.message} ${venv.recoveryHint}`,
      retryable: false,
      recoveryHint: venv.recoveryHint,
      staleHomePath: venv.staleHomePath
    })
  }

  if (options.probeImports) {
    const healthy = await options.probeImports(pythonPath, { cwd: options.cwd, env: options.env })

    if (!healthy) {
      throw new StartupPreflightError({
        code: 'import-failed',
        message: `Backend runtime at ${pythonPath} failed startup import preflight (hermes_cli/aro_cli dependencies missing or broken).`,
        retryable: false,
        recoveryHint: 'Sync the virtual environment dependencies (uv sync --extra web) or click Repair install.'
      })
    }
  }

  return { ok: true, venv }
}

const TERMINAL_ERROR_PATTERNS = [
  /pyvenv\.cfg/i,
  /broken virtual environment/i,
  /uv trampoline failed/i,
  /entity not found \(os error 2\)/i,
  /permission denied|\bEACCES\b|\bEPERM\b/i,
  /no space left on device|\bENOSPC\b/i,
  /address already in use|\bEADDRINUSE\b/i,
  /superseded by a newer connection attempt/i
]

export function isRetryableStartupError(error: unknown): boolean {
  if (error instanceof StartupPreflightError) {
    return error.retryable
  }

  const msg = error instanceof Error ? error.message : String(error ?? '')

  return !TERMINAL_ERROR_PATTERNS.some(pattern => pattern.test(msg))
}

export interface BoundedRetryOptions {
  maxAttempts?: number
  baseDelayMs?: number
  maxDelayMs?: number
  signal?: AbortSignal
  isRetryable?: (error: unknown) => boolean
  onRetry?: (info: { attempt: number; maxAttempts: number; delayMs: number; error: unknown }) => void
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : new Error('Startup retry aborted'))

      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason instanceof Error ? signal.reason : new Error('Startup retry aborted'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Bounded retry for transient startup faults. Fast-fails immediately on
 * terminal preflight errors (broken venv, missing interpreter, permissions,
 * disk full) so recovery UI appears without wasting retries.
 */
export async function runWithBoundedRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: BoundedRetryOptions = {}
): Promise<{ value: T; attempts: number }> {
  const maxAttempts = Math.max(1, Math.min(options.maxAttempts ?? 3, 5))
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 1_000)
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 8_000)
  const isRetryable = options.isRetryable ?? isRetryableStartupError
  const sleep = options.sleep ?? defaultSleep

  let lastError: unknown

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (options.signal?.aborted) {
      throw options.signal.reason instanceof Error ? options.signal.reason : new Error('Startup retry aborted')
    }

    try {
      const value = await operation(attempt)

      return { value, attempts: attempt }
    } catch (error) {
      lastError = error

      if (attempt >= maxAttempts || !isRetryable(error)) {
        throw error
      }

      const delayMs = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1))
      options.onRetry?.({ attempt, maxAttempts, delayMs, error })
      await sleep(delayMs, options.signal)
    }
  }

  throw lastError
}
