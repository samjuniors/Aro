/**
 * Aro Cloud client config: public identifiers from the committed
 * `aro-cloud.config.json`, bundled into the build so a packaged app can sign in
 * and route through the gateway without any environment. The ARO_* variables
 * override for dev and e2e runs (a local gateway, a test key).
 */

import committed from '../aro-cloud.config.json'

import type { FirebaseClientConfig } from './aro-firebase-auth'

export interface AroCloudConfigFile {
  projectId: string
  authDomain: string
  apiKey: string
  googleClientId: string
  gatewayUrl: string
}

export interface AroCloudConfig {
  firebase: FirebaseClientConfig
  /** The one trusted gateway; undefined when Aro Cloud routing is not configured. */
  gatewayUrl?: string
}

export function resolveAroCloudConfig(
  file: AroCloudConfigFile = committed,
  env: NodeJS.ProcessEnv = process.env
): AroCloudConfig {
  return {
    firebase: {
      projectId: file.projectId,
      authDomain: file.authDomain,
      apiKey: env.ARO_FIREBASE_API_KEY || file.apiKey || undefined,
      googleClientId: env.ARO_GOOGLE_OAUTH_DESKTOP_CLIENT_ID || file.googleClientId || undefined
    },
    gatewayUrl: env.ARO_CLOUD_GATEWAY_URL || file.gatewayUrl || undefined
  }
}
