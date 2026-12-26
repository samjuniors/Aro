// Hook between the JSON-RPC client (api/client.ts) and the gateway registry
// (store/gateway.ts). The registry knows which profile a client instance
// serves and whether that profile boots natively over direct stdio; the client
// only asks. Kept in its own module so neither side imports the other (cycle)
// and test mocks of '@/hermes' do not have to supply it.

/** Sends one JSON-RPC call to a native (direct-stdio) profile worker. */
export type NativeGatewayRequest = <T>(
  method: string,
  params: Record<string, unknown>,
  timeoutMs?: number
) => Promise<T>

type Resolver = (gateway: object) => NativeGatewayRequest | null

let resolver: null | Resolver = null

export function setNativeGatewayRequestResolver(next: null | Resolver): void {
  resolver = next
}

export function nativeGatewayRequestFor(gateway: object): NativeGatewayRequest | null {
  return resolver?.(gateway) ?? null
}

/** Settle `request` early when `signal` aborts, as the socket path does. The
 *  stdio channel has no per-call cancel, so the worker may still finish the
 *  call; the caller just stops waiting for it. */
export function abortable<T>(request: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return request
  }

  const reason = () => signal.reason ?? new DOMException('The operation was aborted.', 'AbortError')

  if (signal.aborted) {
    request.catch(() => undefined)

    return Promise.reject(reason())
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(reason())

    signal.addEventListener('abort', onAbort, { once: true })
    request.then(
      value => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      }
    )
  })
}
