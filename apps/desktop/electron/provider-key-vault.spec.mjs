import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'

import electron from 'electron'
import { buildSync } from 'esbuild'
import { test } from 'node:test'

// Bundle the two pure-test entrypoints with the same TS resolution as the Electron fixtures.
const { outputFiles: [unitEntry] } = buildSync({
  stdin: {
    contents: `export { answerProviderKeyRequest, PROVIDER_KEY_PIPE_METHOD } from './provider-key-pipe';
               export { openWindowsProviderKeyVault } from './provider-key-vault';`,
    resolveDir: import.meta.dirname
  }, platform: 'node', format: 'esm', bundle: true, write: false
})
const { answerProviderKeyRequest, PROVIDER_KEY_PIPE_METHOD, openWindowsProviderKeyVault } =
  await import(`data:text/javascript;base64,${Buffer.from(unitEntry.contents).toString('base64')}`)

// This fixture starts Electron, not ELECTRON_RUN_AS_NODE, because safeStorage
// must exercise the actual Windows user's DPAPI key. No BrowserWindow is needed.
test('protects and verifies real DPAPI records per slot and profile', { skip: process.platform !== 'win32', timeout: 20_000 }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-dpapi-test-'))

  try {
    const script = path.join(root, 'exercise.cjs')
    buildSync({
      stdin: {
        resolveDir: import.meta.dirname,
        contents: `
          const assert = require('node:assert/strict')
          const fs = require('node:fs')
          const path = require('node:path')
          const { app, safeStorage } = require('electron')
          const { openWindowsProviderKeyVault } = require('./provider-key-vault')
          const root = __dirname
          const store = path.join(root, 'provider-keys-v1')
          app.setPath('userData', root)
          app.whenReady().then(() => {
            const slots = new Set(['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'])
            const homeA = path.join(root, 'a')
            const homeB = path.join(root, 'b')
            fs.mkdirSync(homeA)
            fs.mkdirSync(homeB)
            const original = 'fixture-key-' + require('node:crypto').randomUUID()
            const vault = (home, storage = safeStorage) => openWindowsProviderKeyVault(root, home, slots, storage)
            const unavailable = { isEncryptionAvailable: () => false,
              encryptString: () => Buffer.from(original), decryptString: () => original }
            assert.throws(() => vault(homeA, unavailable), /unavailable/)
            assert.equal(fs.existsSync(store), false)

            const a = vault(homeA)
            const b = vault(homeB)
            const slot = 'OPENAI_API_KEY'
            const second = 'ANTHROPIC_API_KEY'
            assert.equal(a.read(slot), null)
            assert.throws(() => a.write('UNRELATED_TOKEN', original), /invalid/)
            a.write(slot, original)
            const [recordA] = fs.readdirSync(store).filter(file => file.endsWith('.dpapi'))
            const cipher = fs.readFileSync(path.join(store, recordA))
            assert.equal(cipher.includes(original), false)
            assert.equal(vault(homeA).read(slot) === original, true)
            assert.equal(b.read(slot), null)
            const other = 'separate-fixture-value'
            b.write(slot, other)
            const recordB = path.join(store, fs.readdirSync(store).find(file => file !== recordA && file.endsWith('.dpapi')))
            fs.writeFileSync(recordB, cipher)
            assert.throws(() => b.read(slot), /could not be opened/)
            assert.throws(() => b.write(slot, other), /could not be opened/)
            fs.writeFileSync(recordB, Buffer.from('corrupt'))
            assert.throws(() => b.read(slot), /could not be opened/)
            assert.equal(a.read(slot) === original, true)

            // A simulated failed second DPAPI write leaves the first committed.
            // Retry verifies it without writing again, then finishes the second.
            a.remove(slot)
            let writes = 0
            const interrupted = vault(homeA, {
              isEncryptionAvailable: () => true,
              encryptString: text => {
                if (JSON.parse(text)[0] === 1 && ++writes === 2) throw new Error(original)
                return safeStorage.encryptString(text)
              },
              decryptString: value => safeStorage.decryptString(value)
            })
            const pending = new Map([[slot, original], [second, other]])
            assert.throws(() => interrupted.importLegacy(pending), error =>
              /could not be verified or saved/.test(error.message) && !error.message.includes(original))
            assert.equal(a.read(slot) === original, true)
            assert.equal(a.read(second), null)
            a.importLegacy(pending)
            a.importLegacy(pending)
            assert.throws(() => a.importLegacy(new Map([[slot, other]])), /differs from the legacy entry/)
            assert.equal(a.read(second) === other, true)
            a.write(slot, other)
            assert.equal(a.read(slot) === other, true)
            assert.equal(a.remove(slot), true)
            assert.equal(a.remove(slot), false)
            assert.equal(a.read(slot), null)
            assert.deepEqual(vault(homeA).status(slot), { managed: true, configured: false })
            assert.deepEqual(a.status(second), { managed: true, configured: true })
            const aRecord = path.join(store, recordA)
            const owner = aRecord + '.owner'
            const ownerBytes = fs.readFileSync(owner)
            fs.writeFileSync(owner, 'damaged-marker')
            assert.throws(() => a.status(slot), /could not be opened/)
            assert.throws(() => a.write(slot, other), /could not be opened/)
            fs.writeFileSync(owner, ownerBytes)
            a.write(slot, original)
            const content = fs.readFileSync(aRecord)
            fs.unlinkSync(aRecord)
            assert.deepEqual(a.status(slot), { managed: true, configured: false })
            // Experimental key-only state must not look unmanaged or be silently adopted.
            fs.writeFileSync(aRecord, content)
            fs.unlinkSync(owner)
            assert.throws(() => a.status(slot), /could not be opened/)
            assert.throws(() => a.read(slot), /could not be opened/)
            fs.writeFileSync(owner, ownerBytes)
            assert.deepEqual(vault(homeA).status(slot), { managed: true, configured: true })

            // Directory file identity survives rename but changes when the same path is recreated.
            const renameHome = path.join(root, 'rename-home')
            const renamedHome = path.join(root, 'renamed-home')
            fs.mkdirSync(renameHome)
            const renameValue = 'rename-fixture-value'
            const staleVault = vault(renameHome)
            staleVault.write(slot, renameValue)
            fs.renameSync(renameHome, renamedHome)
            assert.equal(vault(renamedHome).read(slot), renameValue)
            fs.mkdirSync(renameHome)
            assert.throws(() => staleVault.read(slot), /could not be opened/)
            assert.throws(() => staleVault.write(slot, renameValue), /could not be opened/)
            assert.equal(vault(renameHome).read(slot), null)
            fs.rmSync(renamedHome, { recursive: true, force: true })
            fs.mkdirSync(renamedHome)
            assert.equal(vault(renamedHome).read(slot), null)

            const cleanupHome = path.join(root, 'cleanup-home')
            const keepHome = path.join(root, 'keep-home')
            fs.mkdirSync(cleanupHome)
            fs.mkdirSync(keepHome)
            const beforeCleanup = new Set(fs.readdirSync(store))
            const cleanupVault = vault(cleanupHome)
            const keepVault = vault(keepHome)
            cleanupVault.write(slot, 'cleanup-openai-fixture')
            cleanupVault.write(second, 'cleanup-anthropic-fixture')
            const cleanupNames = fs.readdirSync(store).filter(name => !beforeCleanup.has(name))
            const cleanupProfileId = cleanupNames.find(name => name.endsWith('-OPENAI_API_KEY.dpapi')).slice(0, 64)
            fs.writeFileSync(path.join(store, cleanupProfileId + '-' + slot + '.dpapi.12345678.tmp'), Buffer.from('ciphertext-temp'))
            keepVault.write(slot, 'keep-profile-fixture')
            fs.rmSync(cleanupHome, { recursive: true, force: true })
            assert.equal(cleanupVault.removeProfile(), 5)
            assert.equal(cleanupVault.removeProfile(), 0)
            assert.throws(() => cleanupVault.read(slot), /could not be opened/)
            assert.equal(keepVault.read(slot), 'keep-profile-fixture')
            app.exit(0)
          }).catch(() => app.exit(1))
        `
      },
      platform: 'node',
      format: 'cjs',
      bundle: true,
      external: ['electron'],
      outfile: script
    })
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE

    const result = spawnSync(electron, [script], {
      env,
      windowsHide: true,
      timeout: 15_000,
      stdio: 'ignore'
    })

    assert.ifError(result.error)
    assert.equal(result.status, 0)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('does not write files or consult encryption outside Electron main', () => {
  assert.throws(() => openWindowsProviderKeyVault('unused', 'unused', new Set(), {
    isEncryptionAvailable: () => { throw new Error('must not be called') },
    encryptString: () => { throw new Error('must not be called') },
    decryptString: () => { throw new Error('must not be called') }
  }), { message: 'Windows secure provider credential storage is unavailable.' })
})

test('accepts only slot-only broker requests and never reflects resolver errors', () => {
  const request = {
    jsonrpc: '2.0',
    id: `aro-key:${'a'.repeat(32)}`,
    method: PROVIDER_KEY_PIPE_METHOD,
    params: { slot: 'OPENAI_API_KEY' }
  }

  const readKey = () => { throw new Error('fixture-value-that-must-not-escape') }

  assert.equal(answerProviderKeyRequest({ ...request, params: { ...request.params, profile: 'b' } }, readKey), null)
  assert.deepEqual(answerProviderKeyRequest(request, readKey), {
    jsonrpc: '2.0',
    id: request.id,
    error: { code: -32001, message: 'Protected provider credential is unavailable.' }
  })
})

const fixturePython = process.env.ARO_PROVIDER_PIPE_TEST_PYTHON

test('uses only the owned Windows profile key in a real inference turn', { skip: process.platform !== 'win32' || !fixturePython, timeout: 48_000 }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-dpapi-worker-'))
  const repo = path.resolve(import.meta.dirname, '..', '..', '..')

  try {
    const script = path.join(root, 'exercise.cjs')

    buildSync({
      stdin: {
        resolveDir: import.meta.dirname,
        contents: `
          const assert = require('node:assert/strict')
          const fs = require('node:fs')
          const path = require('node:path')
          const crypto = require('node:crypto')
          const { app, safeStorage } = require('electron')
          const { openWindowsProviderKeyVault } = require('./provider-key-vault')
          const { createAroRuntimeSupervisor } = require('./aro-runtime-supervisor')
          const { PROVIDER_KEY_PIPE_METHOD } = require('./provider-key-pipe')
          const root = __dirname
          const repo = ${JSON.stringify(repo)}
          const python = ${JSON.stringify(fixturePython)}
          const fixture = path.join(repo, 'tests', 'tui_gateway', 'provider_key_worker_fixture.py')
          const slot = 'OPENAI_API_KEY'
          const homes = new Map()
          const expected = new Map()
          const logs = []
          app.setPath('userData', root)
          app.whenReady().then(async () => {
            for (const profile of ['a', 'b']) {
              const home = path.join(root, profile)
              fs.mkdirSync(home)
              fs.writeFileSync(path.join(home, 'config.yaml'), JSON.stringify({
                model: { default: 'gpt-4o-mini', provider: 'openai-api', api_mode: 'chat_completions' },
                memory: { memory_enabled: false, user_profile_enabled: false },
                terminal: { cwd: home },
                fallback_providers: [{ provider: 'openai-api', model: 'gpt-4o' }]
              }))
              fs.writeFileSync(path.join(home, '.env'), slot + '=fixture-legacy-' + profile + '\\n')
              const key = 'fixture-' + crypto.randomUUID()
              const vault = openWindowsProviderKeyVault(root, fs.realpathSync(home), new Set([slot]), safeStorage)
              vault.write(slot, key)
              expected.set(profile, crypto.createHash('sha256').update(key).digest('hex'))
              homes.set(profile, { home, vault, key })
            }
            const supervisor = createAroRuntimeSupervisor({
              maxAutoRestarts: 0,
              rememberLog: line => logs.push(line),
              resolveWorkerSpec: profile => {
                const { home, vault } = homes.get(profile)
                const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
                  ['path', 'systemroot', 'windir', 'comspec', 'pathext', 'temp', 'tmp'].includes(name.toLowerCase())))
                return { command: python, cwd: root, baseArgs: ['-u', fixture],
                  env: { ...env, ARO_HOME: home, HERMES_HOME: home, HOME: home, USERPROFILE: home,
                    APPDATA: home, LOCALAPPDATA: home, PYTHONPATH: repo,
                    HERMES_TEST_ISOLATION: '1', HERMES_DISABLE_SELF_UPDATE: '1' },
                  readProviderKey: vault.read }
              }
            })
            try {
              let requestCount = 0
              supervisor.onServerRequest(() => { requestCount++ })
              const got = new Map()
              const both = new Promise((resolve, reject) => {
                const timer = setTimeout(() => {
                  reject(new Error('fixture timed out; ' + JSON.stringify(logs)))
                }, 12_000)
                supervisor.onEvent(event => {
                  if (event.type !== 'fixture.key-digest') return
                  got.set(event.profile, event.payload.digest)
                  if (got.size === 2) { clearTimeout(timer); resolve() }
                })
              })
              await Promise.all([supervisor.start('a'), supervisor.start('b'), both])
              assert.equal(got.get('a'), expected.get('a'))
              assert.equal(got.get('b'), expected.get('b'))
              assert.equal(requestCount, 0)
              assert.equal(supervisor.respondToServerRequest('aro-key:' + '0'.repeat(32), { result: 'spoof' }, 'a'), false)
              await assert.rejects(supervisor.request(PROVIDER_KEY_PIPE_METHOD, { slot }, { profile: 'a' }), /private/)
              const turn = async (profile, session_id) => {
                let timer
                let unsubscribe
                const done = new Promise((resolve, reject) => {
                  timer = setTimeout(() => reject(new Error('no turn completion: ' + JSON.stringify(logs))), 15000)
                  unsubscribe = supervisor.onEvent(event => {
                    if (event.profile === profile && event.sessionId === session_id && event.type === 'message.complete') {
                      resolve(event.payload)
                    }
                  })
                })
                try {
                  await supervisor.request('prompt.submit', { session_id, text: 'Run the protected-key fixture.' }, { profile })
                  return await done
                } finally {
                  clearTimeout(timer)
                  unsubscribe()
                }
              }
              const verify = async (profile, session_id) => {
                const complete = await turn(profile, session_id)
                assert.equal(complete.status, 'complete', JSON.stringify(complete))
                assert.ok(complete.text.includes('verified-inference-' + expected.get(profile)), JSON.stringify(complete))
              }
              const open = async profile => (await supervisor.request('session.create', { source: 'desktop' }, { profile })).session_id
              const [sessionA, sessionB] = await Promise.all(['a', 'b'].map(open))
              await Promise.all([verify('a', sessionA), verify('b', sessionB)])
              const { vault, key } = homes.get('a')
              vault.remove(slot)
              const missing = await turn('a', sessionA)
              assert.equal(missing.status, 'error', JSON.stringify(missing))
              assert.equal(JSON.stringify(missing).includes('fixture-legacy-'), false)
              assert.equal(logs.some(line => line.includes('unexpected fixture HTTP destination')), false)
              vault.write(slot, key)
              await verify('a', sessionA)
              const previous = supervisor.getDiagnostics('a').pid
              const peer = supervisor.getDiagnostics('b').pid
              assert.ok(previous && peer)
              const replacement = await supervisor.restart('a')
              assert.ok(replacement.pid && replacement.pid !== previous)
              assert.equal(supervisor.getDiagnostics('b').pid, peer)
              await Promise.all([verify('a', await open('a')), verify('b', sessionB)])
              for (const [profile, { key }] of homes) {
                assert.equal(JSON.stringify(supervisor.getDiagnostics(profile)).includes(key), false)
                assert.equal(logs.some(line => line.includes(key)), false)
              }
            } finally {
              await supervisor.stopAll()
              assert.deepEqual(supervisor.getActivePids(), [])
            }
            app.exit(0)
          }).catch(error => { console.error(error.message); app.exit(1) })
        `
      },
      platform: 'node',
      format: 'cjs',
      bundle: true,
      external: ['electron'],
      outfile: script
    })
    const env = { ...process.env }

    delete env.ELECTRON_RUN_AS_NODE

    const result = spawnSync(electron, [script], {
      env,
      windowsHide: true,
      timeout: 42_000,
      encoding: 'utf8'
    })

    assert.ifError(result.error)
    assert.equal(result.status, 0, result.stderr)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})


// This fixture deliberately runs before importing the ordinary worker/server or dotenv loader.
test('retains legacy bytes until an owned Python child receives a verified DPAPI acknowledgment', {
  skip: process.platform !== 'win32' || !fixturePython, timeout: 20_000
}, () => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'aro-dpapi-migrate-')))
  const repo = path.resolve(import.meta.dirname, '..', '..', '..')
  try {
    const script = path.join(root, 'exercise.cjs')
    buildSync({
      stdin: {
        resolveDir: import.meta.dirname,
        contents: String.raw`
          const assert = require('node:assert/strict')
          const { spawn } = require('node:child_process')
          const { randomUUID } = require('node:crypto')
          const fs = require('node:fs')
          const path = require('node:path')
          const { app, safeStorage } = require('electron')
          const { answerProviderKeyImport } = require('./provider-key-pipe')
          const { openWindowsProviderKeyVault } = require('./provider-key-vault')
          const root = __dirname
          const repo = ${JSON.stringify(repo)}
          const python = ${JSON.stringify(fixturePython)}
          const childScript = path.join(repo, 'tests', 'aro_cli', 'provider_key_migration_fixture.py')
          const env = { SystemRoot: process.env.SystemRoot, PYTHONPATH: repo, PYTHONNOUSERSITE: '1' }
          const slot = 'OPENAI_API_KEY'
          const home = path.join(root, 'legacy-profile')
          const namesake = path.join(root, 'other-profile')
          const envFile = path.join(home, '.env')
          const key = 'migration-fixture-' + randomUUID()
          const keep = Buffer.from('\ufeff# Keep this comment\r\nUNRELATED=fixture\r\n')
          const original = Buffer.concat([keep, Buffer.from(slot + '="' + key + '"\r\n')])
          app.setPath('userData', root)

          const launch = (vault, mode = 'deliver') => new Promise((resolve, reject) => {
            const child = spawn(python, [childScript, home], { cwd: root, env, windowsHide: true })
            const timer = setTimeout(() => child.kill(), 3000)
            let offerCount = 0
            let pending = ''
            let verified = false
            let leaked = false
            child.stdout.setEncoding('utf8')
            child.stdin.on('error', () => child.kill())
            child.stderr.on('data', data => { leaked ||= data.includes(key) })
            child.stdout.on('data', chunk => {
              pending += chunk
              if (Buffer.byteLength(pending) > 144 * 1024) return void child.kill()
              if (!pending.includes('\n')) return
              const newline = pending.indexOf('\n')
              if (++offerCount !== 1 || newline !== pending.length - 1) return void child.kill()
              const reply = answerProviderKeyImport(pending.slice(0, newline), vault.importLegacy)
              pending = ''
              if (!reply) return void child.kill()
              verified = Array.isArray(reply.result)
              const ack = JSON.stringify(reply)
              leaked ||= ack.includes(key)
              child.stdin.end(mode === 'drop' ? undefined : ack + '\n')
            })
            child.once('error', reject)
            child.once('close', code => {
              clearTimeout(timer)
              resolve({ code, offerCount, verified, leaked })
            })
          })

          app.whenReady().then(async () => {
            fs.mkdirSync(home)
            fs.mkdirSync(namesake)
            fs.writeFileSync(envFile, original)
            const makeVault = dir => openWindowsProviderKeyVault(root, dir, new Set([slot]), safeStorage)
            const vault = makeVault(home)
            vault.write(slot, 'different-fixture')
            assert.deepEqual(await launch(vault), { code: 2, offerCount: 1, verified: false, leaked: false })
            assert.deepEqual(fs.readFileSync(envFile), original)
            vault.remove(slot)

            // Interrupted after verified DPAPI readback, before Python sees the acknowledgment.
            assert.deepEqual(await launch(vault, 'drop'), { code: 2, offerCount: 1, verified: true, leaked: false })
            assert.deepEqual(fs.readFileSync(envFile), original)
            assert.equal(vault.read(slot) === key, true)
            assert.equal(makeVault(namesake).read(slot), null)

            const store = path.join(root, 'provider-keys-v1')
            const record = path.join(store, fs.readdirSync(store).find(file => file.endsWith('.dpapi')))
            const ciphertext = fs.readFileSync(record)
            assert.equal(ciphertext.includes(key), false)
            fs.writeFileSync(record, 'corrupt')
            assert.deepEqual(await launch(vault), { code: 2, offerCount: 1, verified: false, leaked: false })
            assert.deepEqual(fs.readFileSync(envFile), original)
            fs.writeFileSync(record, ciphertext)

            assert.deepEqual(await launch(vault), { code: 0, offerCount: 1, verified: true, leaked: false })
            assert.deepEqual(fs.readFileSync(envFile), keep)
            assert.deepEqual(fs.readdirSync(home).sort(), ['.aro-openai-key-managed', '.env', '.env.write.lock'])
            assert.deepEqual(await launch(vault), { code: 0, offerCount: 0, verified: false, leaked: false })
            app.exit(0)
          }).catch(error => { console.error(error.message); app.exit(1) })
        `
      }, platform: 'node', format: 'cjs', bundle: true, external: ['electron'], outfile: script
    })
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    const result = spawnSync(electron, [script], { env, windowsHide: true, timeout: 18_000, encoding: 'utf8' })
    assert.ifError(result.error)
    assert.equal(result.status, 0, result.stderr)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
