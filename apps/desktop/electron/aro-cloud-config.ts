/**
 * OLYQA Cloud client config: public identifiers from the committed
 * `aro-cloud.config.json`, bundled into the build so a packaged app can sign in
 * and route through the gateway without any environment. The ARO_* variables
 * override for dev and e2e runs only (a local gateway, a test key); an installed
 * app ignores them. See docs/security/SECRETS_AND_CONFIGURATION.md.
 */

import fs from 'node:fs'
import path from 'node:path'
import { parseEnv } from 'node:util'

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
  /** The one trusted gateway; undefined when OLYQA Cloud routing is not configured. */
  gatewayUrl?: string
}

/**
 * Dev/e2e environment for the overrides: `<appRoot>/.env.local` (gitignored; see .env.example)
 * under the real environment, which wins. Read only for this config, never merged into
 * process.env, so it cannot leak into backend child processes.
 */
export function devEnvironment(appRoot: string, processEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  let local: NodeJS.ProcessEnv = {}

  try {
    local = parseEnv(fs.readFileSync(path.join(appRoot, '.env.local'), 'utf8'))
  } catch {
    // No .env.local: nothing to layer.
  }

  return { ...local, ...processEnv }
}

/**
 * `allowEnvOverrides` is false for an installed app (`app.isPackaged`): a public build's identity
 * and trusted gateway come only from the shipped file, never from the launching environment.
 */
export function resolveAroCloudConfig(
  file: AroCloudConfigFile = committed,
  processEnv: NodeJS.ProcessEnv = process.env,
  { allowEnvOverrides = true }: { allowEnvOverrides?: boolean } = {}
): AroCloudConfig {
  const env = allowEnvOverrides ? processEnv : {}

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
