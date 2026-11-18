import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import {
  inspectVenvPyvenvCfg,
  isRetryableStartupError,
  parsePyvenvCfgHome,
  runStartupPreflight,
  runWithBoundedRetry,
  StartupPreflightError
} from './startup-preflight'

describe('parsePyvenvCfgHome', () => {
  it('extracts home path from Windows pyvenv.cfg', () => {
    const cfg = [
      'home = C:\\Users\\Sumit\\AppData\\Roaming\\uv\\python\\cpython-3.14-windows-x86_64-none',
      'implementation = CPython',
      'version_info = 3.14'
    ].join('\r\n')

    assert.equal(
      parsePyvenvCfgHome(cfg),
      'C:\\Users\\Sumit\\AppData\\Roaming\\uv\\python\\cpython-3.14-windows-x86_64-none'
    )
  })
})

describe('inspectVenvPyvenvCfg', () => {
  it('detects a stale Windows venv pointing to a removed user profile', () => {
    const py = 'E:\\Projects\\SamjuniorsProducts\\Aro\\.venv\\Scripts\\python.exe'
    const cfgPath = 'E:\\Projects\\SamjuniorsProducts\\Aro\\.venv\\pyvenv.cfg'

    const result = inspectVenvPyvenvCfg(py, {
      isWindows: true,
      fileExists: target => target === py || target === cfgPath,
      dirExists: () => false,
      readFile: () => 'home = C:\\Users\\Sumit\\AppData\\Roaming\\uv\\python\\cpython-3.14\n'
    })

    assert.equal(result.ok, false)

    if (!result.ok) {
      assert.equal(result.code, 'broken-venv')
      assert.equal(result.staleHomePath, 'C:\\Users\\Sumit\\AppData\\Roaming\\uv\\python\\cpython-3.14')
      assert.match(result.message, /C:\\Users\\Sumit/)
    }
  })

  it('accepts a valid venv whose home directory and python.exe exist', () => {
    const py = 'E:\\Projects\\SamjuniorsProducts\\Aro\\.venv\\Scripts\\python.exe'
    const cfgPath = 'E:\\Projects\\SamjuniorsProducts\\Aro\\.venv\\pyvenv.cfg'
    const homeDir = 'C:\\Users\\User_S\\AppData\\Local\\hermes\\tools\\python-3.14.7+20260901-win32-x64'
    const basePy = `${homeDir}\\python.exe`

    const result = inspectVenvPyvenvCfg(py, {
      isWindows: true,
      fileExists: target => target === py || target === cfgPath || target === basePy,
      dirExists: target => target === homeDir,
      readFile: () => `home = ${homeDir}\nversion_info = 3.14.7\n`
    })

    assert.equal(result.ok, true)

    if (result.ok) {
      assert.equal(result.kind, 'venv-valid')
      assert.equal(result.homePath, homeDir)
    }
  })
})

describe('runStartupPreflight and runWithBoundedRetry', () => {
  it('fast-fails without retrying when pyvenv.cfg is broken', async () => {
    const py = 'E:\\Projects\\Aro\\.venv\\Scripts\\python.exe'
    const cfgPath = 'E:\\Projects\\Aro\\.venv\\pyvenv.cfg'
    let attempts = 0

    await assert.rejects(
      runWithBoundedRetry(
        async () => {
          attempts += 1

          return runStartupPreflight(py, {
            isWindows: true,
            fileExists: target => target === py || target === cfgPath,
            dirExists: () => false,
            readFile: () => 'home = C:\\Users\\Sumit\\missing\n'
          })
        },
        { maxAttempts: 3, sleep: async () => {} }
      ),
      (err: unknown) => err instanceof StartupPreflightError && err.code === 'broken-venv'
    )

    assert.equal(attempts, 1)
    assert.equal(isRetryableStartupError(new Error('uv trampoline failed to spawn Python child process')), false)
  })

  it('retries transient startup failures up to maxAttempts and succeeds on recovery', async () => {
    const delays: number[] = []
    let calls = 0

    const result = await runWithBoundedRetry(
      async () => {
        calls += 1

        if (calls < 3) {
          throw new Error('Timed out connecting to local backend')
        }

        return 'ready'
      },
      {
        maxAttempts: 3,
        baseDelayMs: 500,
        maxDelayMs: 4000,
        onRetry: ({ delayMs }) => delays.push(delayMs),
        sleep: async () => {}
      }
    )

    assert.equal(result.value, 'ready')
    assert.equal(result.attempts, 3)
    assert.deepEqual(delays, [500, 1000])
  })
})
