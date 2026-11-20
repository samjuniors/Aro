import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { buildOptionalGatewayEnv, createHermesServeDesktopAdapter } from './aro-runtime-adapter'

describe('createHermesServeDesktopAdapter', () => {
  it('builds a hermes serve launch plan with optional remote/messaging gateways by default', () => {
    const adapter = createHermesServeDesktopAdapter()

    const plan = adapter.buildLaunchPlan({
      command: 'E:\\Aro\\.venv\\Scripts\\python.exe',
      baseArgs: ['-m', 'hermes_cli.main'],
      profile: 'work'
    })

    assert.equal(plan.compatibilityMode, 'hermes-serve')
    assert.deepEqual(plan.args, ['-m', 'hermes_cli.main', '--profile', 'work', 'serve', '--host', '127.0.0.1', '--port', '0'])
    assert.equal(plan.env.ARO_OPTIONAL_GATEWAYS, '1')
    assert.equal(plan.env.ARO_OPTIONAL_REMOTE_GATEWAY, '1')
    assert.equal(plan.env.ARO_OPTIONAL_MESSAGING_GATEWAYS, '1')
    assert.equal(plan.capabilities.tools, true)
    assert.equal(plan.capabilities.sessions, true)
    assert.equal(plan.capabilities.approvals, true)
    assert.equal(plan.capabilities.streaming, true)
    assert.equal(plan.capabilities.persistence, true)
    assert.equal(plan.capabilities.remoteGatewaysOptional, true)
    assert.equal(plan.capabilities.messagingGatewaysOptional, true)
  })

  it('falls back cleanly to dashboard --no-open for older runtimes without serve', () => {
    const adapter = createHermesServeDesktopAdapter()

    const plan = adapter.buildLaunchPlan({
      command: 'hermes',
      supportsServe: false
    })

    assert.equal(plan.compatibilityMode, 'hermes-dashboard-fallback')
    assert.deepEqual(plan.args, ['dashboard', '--no-open', '--host', '127.0.0.1', '--port', '0'])
  })

  it('honours explicit gateway opt-in without altering base env keys', () => {
    const env = buildOptionalGatewayEnv({ HERMES_DESKTOP: '1' }, { messagingGatewaysEnabled: true })

    assert.equal(env.HERMES_DESKTOP, '1')
    assert.equal(env.ARO_OPTIONAL_REMOTE_GATEWAY, '1')
    assert.equal(env.ARO_OPTIONAL_MESSAGING_GATEWAYS, '0')
    assert.equal(env.ARO_OPTIONAL_GATEWAYS, '0')
  })
})
