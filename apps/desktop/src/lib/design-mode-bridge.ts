/**
 * Design mode (`npm run dev:design`, port 3000, or no Electron preload) runs the
 * renderer in a plain browser. The real bridge is a wide, nested surface
 * (`api`, `hud`, `connections`, ...), so a hand-written stub is always missing
 * something. This wraps whatever stub exists so every unknown member resolves:
 * namespaces are objects, `on*` subscribers return an unsubscribe, and any other
 * call resolves `null`. It never reaches a real backend.
 */
const noop = () => {}
const unsubscribe = () => noop

function inert(name: string): unknown {
  const call = () => (name.startsWith('on') ? unsubscribe : Promise.resolve(null))
  // One stable child per key, so `bridge.api === bridge.api` (effects and
  // memo deps compare these by identity).
  const children = new Map<string, unknown>()

  return new Proxy(call, {
    apply: call,
    get: (_target, key) => {
      if (typeof key === 'symbol' || key === 'then') {
        return undefined
      }

      if (!children.has(key)) {
        children.set(key, inert(key))
      }

      return children.get(key)
    }
  })
}

export function withInertBridge<T extends object>(stub: T): T {
  const cache = new Map<string, unknown>()

  return new Proxy(stub, {
    get(target, key, receiver) {
      if (typeof key === 'symbol' || key in target) {
        return Reflect.get(target, key, receiver)
      }

      if (!cache.has(key)) {
        cache.set(key, inert(key))
      }

      return cache.get(key)
    }
  })
}
