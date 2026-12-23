import assert from 'node:assert/strict'
import { test } from 'node:test'
import { verifyGatewayConfig, FIREBASE_JWKS_URL } from '../scripts/verify-config.mjs'

const valid = () => ({
  name: 'aro-cloud-gateway',
  d1_databases: [{ binding: 'ARO_DB', database_id: '11111111-2222-4333-8444-555555555555' }],
  vars: {
    CF_ACCOUNT_ID: 'abcdef0123456789abcdef0123456789',
    CF_AI_GATEWAY_ID: 'aro',
    JWT_ISSUER: 'https://securetoken.google.com/aro1-e35ac',
    JWT_AUDIENCE: 'aro1-e35ac',
    JWT_JWKS_URL: FIREBASE_JWKS_URL,
    DAILY_REQUEST_LIMIT: '100',
    DAILY_AI_LIMIT: '30'
  }
})

test('Aro1 Firebase and Cloudflare bindings pass preflight without secrets', () => {
  assert.deepEqual(verifyGatewayConfig(valid(), { expectedFirebaseProjectId: 'aro1-e35ac' }), [])
})

test('mismatched Firebase audience, JWKS endpoint, and issuer are rejected', () => {
  for (const [key, value] of [
    ['JWT_AUDIENCE', 'another-project'],
    ['JWT_JWKS_URL', 'https://example.com/keys'],
    ['JWT_ISSUER', 'https://securetoken.google.com/another-project']
  ]) {
    const config = valid()
    config.vars[key] = value
    assert.ok(verifyGatewayConfig(config, { expectedFirebaseProjectId: 'aro1-e35ac' }).length, `${key} must reject invalid Firebase config`)
  }
})

test('refuses placeholder resources and accidental gateway secret exposure', () => {
  for (const field of ['CF_ACCOUNT_ID', 'CF_AI_GATEWAY_ID']) {
    const config = valid()
    config.vars[field] = 'REPLACE_WITH_YOUR_ID'
    assert.ok(verifyGatewayConfig(config).length)
  }
  const config = valid()
  config.vars.CF_AI_GATEWAY_TOKEN = 'do-not-commit-this'
  assert.match(verifyGatewayConfig(config).join(' '), /Worker secret/)
})
