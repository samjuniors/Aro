import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const FRAMEWORK_VERSION = path.join('v4.0.30319', 'csc.exe')

/**
 * Resolve the .NET Framework compiler already present on Windows.
 * Never download or install a compiler as part of packaging.
 */
export function findFrameworkCompiler({
  systemRoot = process.env.SystemRoot,
  exists = fs.existsSync
} = {}) {
  if (!systemRoot) {
    throw new Error('SystemRoot is unavailable; cannot locate the Windows .NET Framework compiler.')
  }

  const candidates = [
    path.join(systemRoot, 'Microsoft.NET', 'Framework64', FRAMEWORK_VERSION),
    path.join(systemRoot, 'Microsoft.NET', 'Framework', FRAMEWORK_VERSION)
  ]

  const compiler = candidates.find(candidate => exists(candidate))
  if (!compiler) {
    throw new Error(
      'Windows provider-key prompt requires the installed .NET Framework compiler ' +
      '(Framework64 or Framework v4.0.30319 csc.exe). No installer or download fallback is used.'
    )
  }

  return compiler
}

/** Return true only when the buffer has a valid DOS and PE signature. */
export function isPortableExecutable(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 0x40 ||
      bytes[0] !== 0x4d || bytes[1] !== 0x5a) {
    return false
  }

  const peOffset = bytes.readUInt32LE(0x3c)
  return peOffset + 4 <= bytes.length &&
    bytes.toString('binary', peOffset, peOffset + 4) === 'PE\0\0'
}

/**
 * Compile the native Windows credential-entry dialog into an ignored build
 * directory. The caller must invoke this only for Windows packaging.
 */
export function buildProviderKeyPrompt({
  appDir = path.resolve(import.meta.dirname, '..'),
  systemRoot = process.env.SystemRoot,
  exists = fs.existsSync,
  mkdir = fs.mkdirSync,
  remove = fs.rmSync,
  stat = fs.statSync,
  read = fs.readFileSync,
  run = execFileSync
} = {}) {
  const source = path.join(appDir, 'electron', 'native', 'provider-key-prompt-win.cs')
  const output = path.join(appDir, 'build', 'provider-key-prompt.exe')

  if (!exists(source) || !stat(source).isFile()) {
    throw new Error(`Windows provider-key prompt source is missing: ${source}`)
  }

  const compiler = findFrameworkCompiler({ systemRoot, exists })
  const frameworkDir = path.dirname(compiler)
  const forms = path.join(frameworkDir, 'System.Windows.Forms.dll')
  const drawing = path.join(frameworkDir, 'System.Drawing.dll')

  for (const reference of [forms, drawing]) {
    if (!exists(reference) || !stat(reference).isFile()) {
      throw new Error(`Required .NET Framework reference is missing: ${reference}`)
    }
  }

  mkdir(path.dirname(output), { recursive: true })
  // Never allow a stale executable to survive a failed or interrupted compile.
  remove(output, { force: true })

  const args = [
    '/nologo',
    '/target:winexe',
    `/out:${output}`,
    `/reference:${forms}`,
    `/reference:${drawing}`,
    source
  ]

  try {
    run(compiler, args, {
      cwd: appDir,
      windowsHide: true,
      stdio: 'pipe',
      timeout: 60_000
    })
  } catch (error) {
    remove(output, { force: true })
    const detail = error?.stderr ? String(error.stderr).trim() : ''
    throw new Error(
      `Could not compile the Windows provider-key prompt helper.${detail ? `\n${detail}` : ''}`
    )
  }

  if (!exists(output) || !stat(output).isFile() || stat(output).size === 0) {
    remove(output, { force: true })
    throw new Error('The Windows provider-key prompt compiler produced no executable.')
  }

  if (!isPortableExecutable(read(output))) {
    remove(output, { force: true })
    throw new Error('The Windows provider-key prompt output is not a valid PE executable.')
  }

  return output
}
