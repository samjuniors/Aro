import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { createPackage } from '@electron/asar'
import { describe, expect, it } from 'vitest'

import { findSecrets, scanPaths } from './scan-artifact-secrets.mjs'

// Fixture strings are assembled at run time so this file itself never matches a scanner.
const fake = {
  openai: ['sk', 'proj', 'A'.repeat(40)].join('-'),
  oauthSecret: ['GOCSPX', 'B'.repeat(28)].join('-'),
  privateKey: ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' '),
  serviceAccount: '{"type": "service_' + 'account"}',
  googleKey: 'AIza' + 'C'.repeat(35)
}

const types = text => findSecrets(text).map(f => f.type)

describe('artifact secret scan', () => {
  it('flags provider keys, OAuth client secrets, private keys and service accounts', () => {
    const found = types(`a=${fake.openai}; b="${fake.oauthSecret}"; ${fake.privateKey}; ${fake.serviceAccount}`)

    expect(found).toEqual(
      expect.arrayContaining(['openai_key', 'google_oauth_client_secret', 'private_key', 'service_account'])
    )
  })

  it('lets the shipped public client config through and nothing else of that shape', () => {
    expect(findSecrets(`apiKey:"${fake.googleKey}"`, { allowed: [fake.googleKey] })).toEqual([])
    expect(types(`apiKey:"${fake.googleKey}"`)).toEqual(['google_api_key'])
  })

  it('flags a build machine username in paths, as privacy rather than credential', () => {
    const [finding] = findSecrets('sourceRoot:"C:\\\\Users\\\\alice\\\\Projects\\\\Aro\\\\"')

    expect(finding).toMatchObject({ type: 'build_machine_user_path', kind: 'privacy' })
  })

  it('never returns the matched value', () => {
    expect(JSON.stringify(findSecrets(fake.openai))).not.toContain(fake.openai)
  })

  // A packaged release keeps the main-process bundle inside resources/app.asar; scanning the
  // release folder must look inside it, not skip it as a binary.
  it('scans the files inside an app.asar, reporting archive!entry', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-asar-scan-'))

    try {
      const src = path.join(root, 'src', 'dist')
      fs.mkdirSync(src, { recursive: true })
      fs.writeFileSync(path.join(src, 'electron-main.mjs'), `const k = "${fake.openai}"`)
      fs.writeFileSync(path.join(src, 'clean.js'), 'export default 1')
      const release = path.join(root, 'release', 'resources')
      fs.mkdirSync(release, { recursive: true })
      await createPackage(path.join(root, 'src'), path.join(release, 'app.asar'))

      const results = await scanPaths([path.join(root, 'release')])

      expect(results).toHaveLength(1)
      expect(results[0].file).toMatch(/app\.asar!.*electron-main\.mjs$/)
      expect(results[0].findings.map(f => f.type)).toEqual(['openai_key'])
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('clean bundles produce no findings', () => {
    expect(findSecrets('export const x = "hello"; fetch("https://example.com/v1")')).toEqual([])
  })
})
