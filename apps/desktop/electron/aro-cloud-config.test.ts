import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import committed from '../aro-cloud.config.json'

import { devEnvironment, resolveAroCloudConfig } from './aro-cloud-config'
import { getDefaultFirebaseConfig } from './aro-firebase-auth'

const configured = {
  projectId: 'aro1-e35ac',
  authDomain: 'aro1-e35ac.firebaseapp.com',
  apiKey: 'public-web-key',
  googleClientId: 'desktop-client.apps.googleusercontent.com',
  gatewayUrl: 'https://gateway.example'
}

describe('OLYQA Cloud client config', () => {
  it('a packaged build gets its values from the committed file, with no environment', () => {
    const config = resolveAroCloudConfig(configured, {})

    expect(config.firebase).toMatchObject({
      projectId: configured.projectId,
      authDomain: configured.authDomain,
      apiKey: configured.apiKey,
      googleClientId: configured.googleClientId
    })
    expect(config.gatewayUrl).toBe(configured.gatewayUrl)
  })

  it('an empty value means not configured, never an empty-string key or URL', () => {
    const config = resolveAroCloudConfig({ ...configured, apiKey: '', googleClientId: '', gatewayUrl: '' }, {})

    expect(config.firebase.apiKey).toBeUndefined()
    expect(config.firebase.googleClientId).toBeUndefined()
    expect(config.gatewayUrl).toBeUndefined()
  })

  it('dev and e2e overrides in the environment win over the file', () => {
    const config = resolveAroCloudConfig(configured, {
      ARO_FIREBASE_API_KEY: 'dev-key',
      ARO_GOOGLE_OAUTH_DESKTOP_CLIENT_ID: 'dev-client',
      ARO_CLOUD_GATEWAY_URL: 'http://127.0.0.1:8787'
    })

    expect(config.firebase.apiKey).toBe('dev-key')
    expect(config.firebase.googleClientId).toBe('dev-client')
    expect(config.gatewayUrl).toBe('http://127.0.0.1:8787')
  })

  it('an installed app ignores the environment: identity and gateway come only from the shipped file', () => {
    const hostile = {
      ARO_FIREBASE_API_KEY: 'attacker-key',
      ARO_GOOGLE_OAUTH_DESKTOP_CLIENT_ID: 'attacker-client',
      ARO_CLOUD_GATEWAY_URL: 'https://attacker.example'
    }

    expect(resolveAroCloudConfig(configured, hostile, { allowEnvOverrides: false })).toEqual(
      resolveAroCloudConfig(configured, {})
    )
    expect(
      resolveAroCloudConfig({ ...configured, gatewayUrl: '' }, hostile, { allowEnvOverrides: false }).gatewayUrl
    ).toBeUndefined()
  })

  it('dev runs layer a gitignored .env.local under the real environment, without touching process.env', () => {
    const appRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-dev-env-'))
    fs.writeFileSync(
      path.join(appRoot, '.env.local'),
      'ARO_CLOUD_GATEWAY_URL=http://127.0.0.1:8787\nARO_FIREBASE_API_KEY=from-file\n'
    )

    try {
      const env = devEnvironment(appRoot, { ARO_FIREBASE_API_KEY: 'from-shell' })

      expect(resolveAroCloudConfig(configured, env).gatewayUrl).toBe('http://127.0.0.1:8787')
      expect(resolveAroCloudConfig(configured, env).firebase.apiKey).toBe('from-shell')
      expect(process.env.ARO_CLOUD_GATEWAY_URL).toBeUndefined()
      expect(devEnvironment(path.join(appRoot, 'missing'), {})).toEqual({})
    } finally {
      fs.rmSync(appRoot, { recursive: true, force: true })
    }
  })

  it('the committed file names a project and, if set, an https gateway', () => {
    expect(committed.projectId).toBeTruthy()
    expect(committed.authDomain).toBeTruthy()
    expect(committed.gatewayUrl === '' || committed.gatewayUrl.startsWith('https://')).toBe(true)
  })

  it('the Firebase defaults and the committed file name the same project', () => {
    const defaults = getDefaultFirebaseConfig()

    expect(defaults.projectId).toBe(committed.projectId)
    expect(defaults.authDomain).toBe(committed.authDomain)
  })
})
