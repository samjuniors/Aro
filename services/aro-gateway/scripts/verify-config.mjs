import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

export function verifyGatewayConfig(config, { expectedFirebaseProjectId } = {}) {
  const problems = []
  const vars = config?.vars ?? {}
  const db = config?.d1_databases?.find(d => d.binding === 'ARO_DB')
  const hasPlaceholder = value => typeof value !== 'string' || value.trim().length === 0 || /REPLACE_|YOUR_|PLACEHOLDER|<|>/i.test(value)
  const check = (ok, message) => { if (!ok) problems.push(message) }

  check(config?.name === 'aro-cloud-gateway', 'Worker name must be aro-cloud-gateway')
  check(Boolean(db) && !hasPlaceholder(db?.database_id) && /^[0-9a-f-]{36}$/i.test(db.database_id), 'A real ARO_DB D1 database UUID is required')
  check(!hasPlaceholder(vars.CF_ACCOUNT_ID) && /^[0-9a-f]{32}$/i.test(vars.CF_ACCOUNT_ID || ''), 'A real CF_ACCOUNT_ID is required')
  check(!hasPlaceholder(vars.CF_AI_GATEWAY_ID) && /^[a-zA-Z0-9_-]{1,64}$/.test(vars.CF_AI_GATEWAY_ID || ''), 'CF_AI_GATEWAY_ID is required')
  check(!hasPlaceholder(vars.JWT_ISSUER) && /^https:\/\//.test(vars.JWT_ISSUER || ''), 'JWT_ISSUER must be a valid HTTPS issuer')
  check(!hasPlaceholder(vars.JWT_AUDIENCE), 'JWT_AUDIENCE is required')
  check(!hasPlaceholder(vars.JWT_JWKS_URL) && /^https:\/\//.test(vars.JWT_JWKS_URL || ''), 'JWT_JWKS_URL must be HTTPS')
  const firebaseProjectId = typeof vars.JWT_ISSUER === 'string' && vars.JWT_ISSUER.startsWith('https://securetoken.google.com/')
    ? vars.JWT_ISSUER.slice('https://securetoken.google.com/'.length)
    : null
  if (firebaseProjectId !== null) {
    check(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(firebaseProjectId), 'Invalid Firebase project ID in JWT_ISSUER')
    check(vars.JWT_AUDIENCE === firebaseProjectId, 'Firebase JWT_AUDIENCE must exactly match the Project ID in JWT_ISSUER')
    check(vars.JWT_JWKS_URL === FIREBASE_JWKS_URL, 'Firebase JWT_JWKS_URL must be the official Firebase JWKS endpoint')
  }
  if (expectedFirebaseProjectId) {
    check(firebaseProjectId === expectedFirebaseProjectId, `JWT_ISSUER must use Firebase project ${expectedFirebaseProjectId}`)
    check(vars.JWT_AUDIENCE === expectedFirebaseProjectId, `JWT_AUDIENCE must be ${expectedFirebaseProjectId}`)
  }
  check(!('CF_AI_GATEWAY_TOKEN' in vars) && !('CF_AI_GATEWAY_TOKEN' in (config || {})), 'Never put CF_AI_GATEWAY_TOKEN in wrangler.jsonc; use a Worker secret')
  for (const key of ['DAILY_REQUEST_LIMIT', 'DAILY_AI_LIMIT']) {
    const n = Number(vars[key])
    check(Number.isSafeInteger(n) && n >= 1 && n <= 10000, `${key} must be an integer between 1 and 10000`)
  }
  return problems
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/verify-config.mjs')) {
  const location = resolve(process.argv[2] || 'wrangler.jsonc')
  const expectedFirebaseProjectId = process.argv[3]
  try {
    const config = JSON.parse(await readFile(location, 'utf8'))
    const errors = verifyGatewayConfig(config, { expectedFirebaseProjectId })
    if (errors.length) {
      for (const error of errors) console.error(`INVALID: ${error}`)
      process.exitCode = 1
    } else {
      console.log('Configuration preflight PASS (no deployment; Worker secret and live auth not checked)')
    }
  } catch (error) {
    console.error(`Configuration preflight FAILED: ${error.message}`)
    process.exitCode = 1
  }
}
