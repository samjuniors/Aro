import { type AroRuntimeCapabilities, type AroRuntimeTransportMode } from './aro-runtime-types'
import { dashboardFallbackArgs, serveBackendArgs } from './backend-command'
import {
  type BoundedRetryOptions,
  inspectVenvPyvenvCfg,
  runStartupPreflight,
  type RunStartupPreflightOptions,
  runWithBoundedRetry,
  type StartupPreflightOutcome,
  type VenvPreflightResult
} from './startup-preflight'

export type { AroRuntimeCapabilities, AroRuntimeTransportMode }

export interface AroRuntimeLaunchPlan {
  command: string
  args: string[]
  env: NodeJS.ProcessEnv
  capabilities: AroRuntimeCapabilities
  compatibilityMode: 'aro-direct-stdio' | 'hermes-serve' | 'hermes-dashboard-fallback'
}

export function resolveAroRuntimeTransportMode(env: NodeJS.ProcessEnv = process.env): 'direct-stdio' | 'hermes-serve' {
  const raw = String(env.ARO_RUNTIME_TRANSPORT || '')
    .trim()
    .toLowerCase()

  // Native stdio is the default; hermes serve is an explicit compatibility opt-out (ADR-0031 §8).
  if (raw === 'hermes-serve' || raw === 'serve' || raw === 'compat') {
    return 'hermes-serve'
  }

  return 'direct-stdio'
}

export interface OptionalGatewayPolicy {
  remoteGatewaysEnabled?: boolean
  messagingGatewaysEnabled?: boolean
}

/**
 * Desktop local runtime treats remote and messaging gateways (Telegram,
 * Discord, Slack, WhatsApp, SSH/Cloud remote bridges) as strictly optional
 * capabilities. Setting these flags tells the backend not to fail or block
 * local desktop startup on optional gateway warmups or adapters.
 */
export function buildOptionalGatewayEnv(
  baseEnv: NodeJS.ProcessEnv = {},
  policy: OptionalGatewayPolicy = {}
): NodeJS.ProcessEnv {
  const remoteOptional =
    policy.remoteGatewaysEnabled !== undefined
      ? policy.remoteGatewaysEnabled !== true
      : baseEnv.ARO_OPTIONAL_REMOTE_GATEWAY !== '0' && baseEnv.ARO_OPTIONAL_GATEWAYS !== '0'

  const messagingOptional =
    policy.messagingGatewaysEnabled !== undefined
      ? policy.messagingGatewaysEnabled !== true
      : baseEnv.ARO_OPTIONAL_MESSAGING_GATEWAYS !== '0' && baseEnv.ARO_OPTIONAL_GATEWAYS !== '0'

  return {
    ...baseEnv,
    ARO_OPTIONAL_GATEWAYS: remoteOptional && messagingOptional ? '1' : '0',
    ARO_OPTIONAL_REMOTE_GATEWAY: remoteOptional ? '1' : '0',
    ARO_OPTIONAL_MESSAGING_GATEWAYS: messagingOptional ? '1' : '0'
  }
}

export interface AroDesktopRuntimeAdapter {
  readonly id: 'aro-direct-stdio' | 'aro-hermes-serve'
  readonly capabilities: AroRuntimeCapabilities
  buildLaunchPlan(params: {
    command: string
    profile?: string
    supportsServe?: boolean
    baseArgs?: string[]
    env?: NodeJS.ProcessEnv
    gatewayPolicy?: OptionalGatewayPolicy
  }): AroRuntimeLaunchPlan
  inspectVenv(pythonPath: string, options?: RunStartupPreflightOptions): VenvPreflightResult
  preflight(pythonPath: string, options?: RunStartupPreflightOptions): Promise<StartupPreflightOutcome>
  startWithRetry<T>(
    operation: (attempt: number) => Promise<T>,
    options?: BoundedRetryOptions
  ): Promise<{ value: T; attempts: number }>
}

/**
 * OLYQA-owned direct stdio worker adapter backed by `python -u -m tui_gateway.entry`.
 *
 * Runs the full agent engine (models, tools, MCP, browser, computer-use,
 * sessions, approvals, streaming, subagents, SQLite persistence) over direct
 * stdin/stdout JSON-RPC 2.0 pipes — no HTTP server, no WebSocket port binding,
 * and no Hermes Gateway required for normal local execution.
 */
export function createDirectStdioDesktopAdapter(
  defaultGatewayPolicy: OptionalGatewayPolicy = {}
): AroDesktopRuntimeAdapter {
  const capabilities: AroRuntimeCapabilities = {
    protocol: 'aro-direct-stdio-jsonrpc-v1',
    tools: true,
    mcp: true,
    browser: true,
    computerUse: true,
    sessions: true,
    approvals: true,
    streaming: true,
    persistence: true,
    subagents: true,
    backgroundJobs: true,
    requiresHttpServer: false,
    requiresHermesGateway: false,
    remoteGatewaysOptional: defaultGatewayPolicy.remoteGatewaysEnabled !== true,
    messagingGatewaysOptional: defaultGatewayPolicy.messagingGatewaysEnabled !== true
  }

  return {
    id: 'aro-direct-stdio',
    capabilities,
    buildLaunchPlan({ command, baseArgs = [], env = {}, gatewayPolicy }) {
      const effectivePolicy = { ...defaultGatewayPolicy, ...gatewayPolicy }
      const args = [...baseArgs, '-u', '-m', 'tui_gateway.entry']

      return {
        command,
        args,
        env: {
          ...buildOptionalGatewayEnv(env, effectivePolicy),
          PYTHONUNBUFFERED: '1',
          PYTHONIOENCODING: 'utf-8',
          HERMES_DESKTOP: '1'
        },
        capabilities: {
          ...capabilities,
          remoteGatewaysOptional: effectivePolicy.remoteGatewaysEnabled !== true,
          messagingGatewaysOptional: effectivePolicy.messagingGatewaysEnabled !== true
        },
        compatibilityMode: 'aro-direct-stdio'
      }
    },
    inspectVenv(pythonPath, options) {
      return inspectVenvPyvenvCfg(pythonPath, options)
    },
    preflight(pythonPath, options) {
      return runStartupPreflight(pythonPath, options)
    },
    startWithRetry(operation, options) {
      return runWithBoundedRetry(operation, options)
    }
  }
}

/**
 * OLYQA-owned desktop runtime adapter backed by `hermes serve` wire protocol.
 *
 * Preserves 100% compatibility with existing tools, sessions, approvals,
 * streaming events, and SQLite persistence while giving OLYQA a single owned
 * boundary for startup preflight, bounded retry, and optional gateway policy.
 */
export function createHermesServeDesktopAdapter(
  defaultGatewayPolicy: OptionalGatewayPolicy = {}
): AroDesktopRuntimeAdapter {
  const capabilities: AroRuntimeCapabilities = {
    protocol: 'hermes-serve-jsonrpc-v1',
    tools: true,
    sessions: true,
    approvals: true,
    streaming: true,
    persistence: true,
    remoteGatewaysOptional: defaultGatewayPolicy.remoteGatewaysEnabled !== true,
    messagingGatewaysOptional: defaultGatewayPolicy.messagingGatewaysEnabled !== true
  }

  return {
    id: 'aro-hermes-serve',
    capabilities,
    buildLaunchPlan({ command, profile, supportsServe = true, baseArgs = [], env = {}, gatewayPolicy }) {
      const serveArgs = [...baseArgs, ...serveBackendArgs(profile)]
      const args = supportsServe ? serveArgs : dashboardFallbackArgs(serveArgs)
      const effectivePolicy = { ...defaultGatewayPolicy, ...gatewayPolicy }

      return {
        command,
        args,
        env: buildOptionalGatewayEnv(env, effectivePolicy),
        capabilities: {
          ...capabilities,
          remoteGatewaysOptional: effectivePolicy.remoteGatewaysEnabled !== true,
          messagingGatewaysOptional: effectivePolicy.messagingGatewaysEnabled !== true
        },
        compatibilityMode: supportsServe ? 'hermes-serve' : 'hermes-dashboard-fallback'
      }
    },
    inspectVenv(pythonPath, options) {
      return inspectVenvPyvenvCfg(pythonPath, options)
    },
    preflight(pythonPath, options) {
      return runStartupPreflight(pythonPath, options)
    },
    startWithRetry(operation, options) {
      return runWithBoundedRetry(operation, options)
    }
  }
}
