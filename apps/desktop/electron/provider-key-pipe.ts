/** Private Electron-main ↔ owned Python child protocol. Not a renderer RPC. */
export const PROVIDER_KEY_PIPE_METHOD = 'aro.private.provider_key'
export const PROVIDER_KEY_PIPE_ARG = '--aro-provider-key-pipe'

const ID_PREFIX = 'aro-key:'
const REQUEST_ID = /^aro-key:[a-f0-9]{32}$/u
const SLOT = /^[A-Z_][A-Z0-9_]{0,127}$/u
const LIMIT = 8192

export function isProviderKeyPipeId(id: unknown): boolean {
  return typeof id === 'string' && id.startsWith(ID_PREFIX)
}

export function isProviderKeySlot(slot: unknown): slot is string {
  return typeof slot === 'string' && SLOT.test(slot)
}

export function isProviderKeyValue(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length > 0 && Buffer.byteLength(value) <= LIMIT && !/[\p{Cc}\p{Cs}]/u.test(value)
  )
}

/** Only the worker's launch spec provides the resolver; the frame cannot name a home or profile. */
export function answerProviderKeyRequest(
  frame: Record<string, unknown>,
  readOwnKey: (slot: string) => string | null
): Record<string, unknown> | null {
  const { id, params } = frame

  if (
    frame.jsonrpc !== '2.0' ||
    frame.method !== PROVIDER_KEY_PIPE_METHOD ||
    typeof id !== 'string' ||
    !REQUEST_ID.test(id) ||
    !params ||
    typeof params !== 'object' ||
    Array.isArray(params) ||
    Object.keys(params).length !== 1 ||
    !('slot' in params) ||
    !isProviderKeySlot(params.slot)
  ) {
    return null
  }

  try {
    const key = readOwnKey(params.slot)

    if (key === null || isProviderKeyValue(key)) {
      return { jsonrpc: '2.0', id, result: key }
    }
  } catch {
    // Do not forward filesystem, codec or DPAPI exceptions (including their causes).
  }

  return { jsonrpc: '2.0', id, error: { code: -32001, message: 'Protected provider credential is unavailable.' } }
}

export const PROVIDER_KEY_IMPORT_METHOD = 'aro.private.provider_key.import'
const IMPORT_ID = /^aro-import:[a-f0-9]{32}$/u
const IMPORT_LINE_LIMIT = 144 * 1024
const IMPORT_SLOT_LIMIT = 8

/** One bounded startup offer from an owned child; the callback is bound to its launch profile. */
export function answerProviderKeyImport(
  line: string,
  verifyPersisted: (entries: ReadonlyMap<string, string>) => void
): Record<string, unknown> | null {
  if (Buffer.byteLength(line) > IMPORT_LINE_LIMIT) {
    return null
  }

  let frame: Record<string, unknown>

  try {
    frame = JSON.parse(line)
  } catch {
    return null
  }

  if (!frame || typeof frame !== 'object' || Array.isArray(frame) || Object.keys(frame).length !== 4) {
    return null
  }
  const { id, params } = frame

  if (
    frame.jsonrpc !== '2.0' ||
    frame.method !== PROVIDER_KEY_IMPORT_METHOD ||
    typeof id !== 'string' ||
    !IMPORT_ID.test(id) ||
    !Array.isArray(params) ||
    !params.length ||
    params.length > IMPORT_SLOT_LIMIT
  ) {
    return null
  }

  const entries = new Map<string, string>()

  for (const entry of params) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      !isProviderKeySlot(entry[0]) ||
      !isProviderKeyValue(entry[1]) ||
      entries.has(entry[0])
    ) {
      return null
    }

    entries.set(entry[0], entry[1])
  }

  try {
    verifyPersisted(entries)

    return { jsonrpc: '2.0', id, result: [...entries.keys()] }
  } catch {
    return { jsonrpc: '2.0', id, error: { code: -32001, message: 'Protected provider credentials were not verified.' } }
  } finally {
    entries.clear()
  }
}
