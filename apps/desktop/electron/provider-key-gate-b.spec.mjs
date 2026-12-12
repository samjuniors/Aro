import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import electron from 'electron'
import { buildSync } from 'esbuild'
import { test } from 'node:test'

const fixturePython = process.env.ARO_PROVIDER_PIPE_TEST_PYTHON

test(
  'migrates legacy .env pre-dotenv and completes a protected-vault worker inference turn',
  { skip: process.platform !== 'win32' || !fixturePython, timeout: 45_000 },
  () => {
    const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'aro-gateb-e2e-')))
    const repo = path.resolve(import.meta.dirname, '..', '..', '..')

    try {
      const script = path.join(root, 'exercise.cjs')

      buildSync({
        stdin: {
          resolveDir: import.meta.dirname,
          contents: String.raw`
            const assert = require('node:assert/strict')
            const crypto = require('node:crypto')
            const fs = require('node:fs')
            const path = require('node:path')
            const { app, safeStorage } = require('electron')
            const { prepareWindowsWorkerProviderVault } = require('./provider-key-broker')
            const { createAroRuntimeSupervisor } = require('./aro-runtime-supervisor')

            const root = __dirname
            const userData = path.join(root, 'userData')
            const home = path.join(root, 'profile')
            const repo = ${JSON.stringify(repo)}
            const python = ${JSON.stringify(fixturePython)}
            const fixture = path.join(repo, 'tests', 'tui_gateway', 'provider_key_worker_fixture.py')
            const key = 'gateb-legacy-' + crypto.randomUUID()
            const expectedDigest = crypto.createHash('sha256').update(key).digest('hex')
            const keepHeader = Buffer.from('\ufeff# Keep header\r\nUNRELATED=keep\r\n')
            const envBytes = Buffer.concat([keepHeader, Buffer.from('OPENAI_API_KEY="' + key + '"\r\n')])
            const logs = []

            fs.mkdirSync(userData, { recursive: true })
            fs.mkdirSync(home, { recursive: true })
            fs.writeFileSync(path.join(home, 'config.yaml'), JSON.stringify({
              model: { default: 'gpt-4o-mini', provider: 'openai-api', api_mode: 'chat_completions' },
              memory: { memory_enabled: false, user_profile_enabled: false },
              terminal: { cwd: home },
              fallback_providers: [{ provider: 'openai-api', model: 'gpt-4o' }]
            }))
            fs.writeFileSync(path.join(home, '.env'), envBytes)

            app.setPath('userData', userData)
            app.whenReady().then(async () => {
              const baseEnv = Object.fromEntries(
                Object.entries(process.env).filter(([name]) =>
                  ['path', 'systemroot', 'windir', 'comspec', 'pathext', 'temp', 'tmp'].includes(name.toLowerCase())
                )
              )
              const workerEnv = {
                ...baseEnv,
                ARO_HOME: home,
                HERMES_HOME: home,
                HOME: home,
                USERPROFILE: home,
                APPDATA: home,
                LOCALAPPDATA: home,
                PYTHONPATH: repo,
                HERMES_TEST_ISOLATION: '1',
                HERMES_DISABLE_SELF_UPDATE: '1'
              }

              const broker = await prepareWindowsWorkerProviderVault({
                userData,
                canonicalHome: home,
                python,
                cwd: repo,
                env: workerEnv,
                storage: safeStorage,
                trustedPids: [
                  process.pid,
                  ${process.pid},
                  ${process.ppid},
                  ...app.getAppMetrics().map(m => m.pid).filter(pid => Number.isInteger(pid) && pid > 0)
                ]
              })

              assert.ok(broker)
              assert.deepEqual(fs.readFileSync(path.join(home, '.env')), keepHeader)
              assert.equal(fs.existsSync(path.join(home, '.aro-openai-key-managed')), true)

              const supervisor = createAroRuntimeSupervisor({
                maxAutoRestarts: 0,
                rememberLog: line => logs.push(line),
                resolveWorkerSpec: () => ({
                  command: python,
                  cwd: root,
                  baseArgs: ['-u', fixture],
                  env: workerEnv,
                  readProviderKey: broker.readProviderKey
                })
              })

              try {
                let gotDigest = ''
                const digestReady = new Promise((resolve, reject) => {
                  const timer = setTimeout(() => reject(new Error('fixture digest timeout: ' + JSON.stringify(logs))), 12_000)
                  supervisor.onEvent(event => {
                    if (event.type === 'fixture.key-digest') {
                      gotDigest = event.payload.digest
                      clearTimeout(timer)
                      resolve()
                    }
                  })
                })

                await Promise.all([supervisor.start('default'), digestReady])
                assert.equal(gotDigest, expectedDigest)

                const created = await supervisor.request('session.create', { source: 'desktop' }, { profile: 'default' })
                const turnDone = new Promise((resolve, reject) => {
                  const timer = setTimeout(() => reject(new Error('turn timeout: ' + JSON.stringify(logs))), 15_000)
                  const unsub = supervisor.onEvent(event => {
                    if (event.sessionId === created.session_id && event.type === 'message.complete') {
                      clearTimeout(timer)
                      unsub()
                      resolve(event.payload)
                    }
                  })
                })

                await supervisor.request('prompt.submit', { session_id: created.session_id, text: 'Gate B check' }, { profile: 'default' })
                const complete = await turnDone
                assert.equal(complete.status, 'complete', JSON.stringify(complete))
                assert.ok(complete.text.includes('verified-inference-' + expectedDigest), JSON.stringify(complete))
                assert.equal(logs.some(line => line.includes(key)), false)
              } finally {
                await supervisor.stopAll()
              }

              app.exit(0)
            }).catch(err => {
              console.error(err?.stack || err?.message || String(err))
              app.exit(1)
            })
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
  }
)
