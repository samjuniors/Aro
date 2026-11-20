export type AroRuntimeTransportMode = 'direct-stdio' | 'hermes-serve' | 'remote'
export type AroWorkerState = 'stopped' | 'starting' | 'ready' | 'restarting' | 'crashed' | 'unavailable'

export interface AroRuntimeCapabilities {
  protocol: 'aro-direct-stdio-jsonrpc-v1' | 'hermes-serve-jsonrpc-v1'
  tools: true
  mcp?: true
  browser?: true
  computerUse?: true
  sessions: true
  approvals: true
  streaming: true
  persistence: true
  subagents?: true
  backgroundJobs?: true
  requiresHttpServer?: boolean
  requiresHermesGateway?: boolean
  remoteGatewaysOptional: boolean
  messagingGatewaysOptional: boolean
}

export interface AroRuntimeDiagnostics {
  state: AroWorkerState
  transport: AroRuntimeTransportMode
  preferredLocalTransport: 'direct-stdio' | 'hermes-serve'
  profile: string
  pid: number | null
  startedAt: number | null
  replayEpoch: string | null
  restartCount: number
  maxAutoRestarts: number
  lastError: string | null
  lastExitCode: number | null
  lastExitSignal: string | null
  recentStderr: string[]
  capabilities: AroRuntimeCapabilities
}
