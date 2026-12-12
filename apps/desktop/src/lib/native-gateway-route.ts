// Hook between the JSON-RPC client (api/client.ts) and the gateway registry
// (store/gateway.ts). The registry knows which profile a client instance
// serves and whether that profile boots natively over direct stdio; the client
// only asks. Kept in its own module so neither side imports the other (cycle)
// and test mocks of '@/hermes' do not have to supply it.

/** Sends one JSON-RPC call to a native (direct-stdio) profile worker. */
export type NativeGatewayRequest = <T>(method: string, params: Record<string, unknown>, timeoutMs?: number) => Promise<T>

type Resolver = (gateway: object) => NativeGatewayRequest | null

let resolver: null | Resolver = null

export function setNativeGatewayRequestResolver(next: null | Resolver): void {
  resolver = next
}

export function nativeGatewayRequestFor(gateway: object): NativeGatewayRequest | null {
  return resolver?.(gateway) ?? null
}
