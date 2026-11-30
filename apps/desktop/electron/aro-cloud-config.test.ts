import { describe, expect, it } from 'vitest'

import committed from '../aro-cloud.config.json'

import { resolveAroCloudConfig } from './aro-cloud-config'
import { getDefaultFirebaseConfig } from './aro-firebase-auth'

const configured = {
  projectId: 'aro1-e35ac',
  authDomain: 'aro1-e35ac.firebaseapp.com',
  apiKey: 'public-web-key',
  googleClientId: 'desktop-client.apps.googleusercontent.com',
  gatewayUrl: 'https://gateway.example'
}

describe('Aro Cloud client config', () => {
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
