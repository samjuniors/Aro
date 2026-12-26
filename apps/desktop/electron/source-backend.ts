import { existsSync } from 'node:fs'
import path from 'node:path'

import { buildDesktopBackendEnv } from './backend-env'
import { execProbe, PROBE_TIMEOUT_MS } from './backend-probes'
import { resolveSourcePython } from './source-python'
import { inspectVenvPyvenvCfg, isVenvPreflightBroken, StartupPreflightError } from './startup-preflight'
import { resolveInstallationLauncher } from './updater-process'

export interface SourceBackend {
  kind: 'command' | 'python'
  label: string
  command: string
  args: string[]
  env: NodeJS.ProcessEnv
  root: string
  bootstrap: false
  shell: boolean
  local: 'installed'
}

interface SourceOptions {
  isWindows?: boolean
  env?: NodeJS.ProcessEnv
}

/** A development checkout may still contain a venv from an older Python ABI. */
export async function resolveDevelopmentBackend(
  root: string,
  args: string[],
  options: SourceOptions & { hermesHome?: string; override?: string } = {}
): Promise<SourceBackend | null> {
  const override = options.override
    ? resolveSourcePython(root, { override: options.override, isWindows: options.isWindows })
    : null

  if (override === options.override) {
    return createSourcePythonBackend(root, override, args, options)
  }

  const managed = await resolveSourceInstallationBackend(root, args, options)

  return (
    managed ??
    createSourcePythonBackend(root, resolveSourcePython(root, { isWindows: options.isWindows }), args, options)
  )
}

/** Keep the validated command. PM owns interpreter and generation selection. */
export async function resolveSourceInstallationBackend(
  root: string,
  args: string[],
  options: SourceOptions & { hermesHome?: string } = {}
): Promise<SourceBackend | null> {
  if (!existsSync(path.join(root, 'aro_cli', 'main.py')) && !existsSync(path.join(root, 'hermes_cli', 'main.py'))) {
    return null
  }

  const isWindows: boolean = options.isWindows ?? process.platform === 'win32'
  const launcher: string | null = resolveInstallationLauncher(root, isWindows, options.hermesHome)

  if (!launcher) {
    return null
  }

  const shell: boolean = isWindows && /\.(cmd|bat)$/i.test(launcher)
  const command: string = shell ? `"${launcher}"` : launcher
  const env: NodeJS.ProcessEnv = buildDesktopBackendEnv({ currentEnv: options.env ?? process.env })

  try {
    await execProbe(command, ['--version'], {
      cwd: root,
      env: { ...process.env, ...options.env, ...env },
      shell,
      stdio: 'ignore',
      timeout: PROBE_TIMEOUT_MS,
      windowsHide: true
    })
  } catch {
    return null
  }

  return {
    kind: 'command',
    label: `OLYQA at ${root}`,
    command,
    args: [...args],
    env,
    root,
    bootstrap: false,
    shell,
    local: 'installed'
  }
}

/** Developer overrides retain their interpreter, even outside the checkout. */
export function createSourcePythonBackend(
  root: string,
  python: string | null,
  args: string[],
  options: SourceOptions = {}
): SourceBackend | null {
  if (!python) {
    return null
  }

  let command: string = python
  const isWindows: boolean = options.isWindows ?? process.platform === 'win32'

  if (isWindows && /[\\/]pythonw\.exe$/i.test(python)) {
    // Use only the console interpreter beside the selected windowless one.
    const consolePython: string = python.replace(/pythonw\.exe$/i, 'python.exe')

    if (existsSync(consolePython)) {
      command = consolePython
    }
  }

  const venvCheck = inspectVenvPyvenvCfg(command, { isWindows })

  if (isVenvPreflightBroken(venvCheck) && venvCheck.code === 'broken-venv') {
    throw new StartupPreflightError({
      code: venvCheck.code,
      message: `${venvCheck.message} ${venvCheck.recoveryHint}`,
      retryable: false,
      recoveryHint: venvCheck.recoveryHint,
      staleHomePath: venvCheck.staleHomePath
    })
  }

  return {
    kind: 'python',
    label: `OLYQA source at ${root}`,
    command,
    args: ['-m', 'hermes_cli.main', ...args],
    // The backend runs in the user's workspace cwd, and the selected
    // interpreter need not have this checkout installed: name it explicitly.
    // (The scrubbed inherited value could point at another checkout.)
    env: { ...buildDesktopBackendEnv({ currentEnv: options.env ?? process.env }), PYTHONPATH: root },
    root,
    bootstrap: false,
    shell: false,
    local: 'installed'
  }
}
