// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import {
  HERMES_HUB_FALLBACK_ORIGIN,
  HERMES_HUB_ORIGIN,
  isHermesHubClipboardWrite,
  isHermesHubExternalUrl,
  isHermesHubOrigin
} from './hub-iframe-policy'
import { createWindowOpenHandler, describeDeniedUrl } from './window-open-policy'

describe('hub-iframe-policy predicates', () => {
  it('keeps the hub origin allowlist empty in OLYQA builds', () => {
    expect(HERMES_HUB_ORIGIN).toBe('')
    expect(HERMES_HUB_FALLBACK_ORIGIN).toBe('')

    // Upstream Hermes docs origins, opaque sandboxed frames, data URLs,
    // look-alikes, empty strings, and absent origins never qualify.
    expect(isHermesHubOrigin(HERMES_HUB_ORIGIN)).toBe(false)
    expect(isHermesHubOrigin(HERMES_HUB_FALLBACK_ORIGIN)).toBe(false)
    expect(isHermesHubOrigin('https://hermes-agent.nousresearch.com')).toBe(false)
    expect(isHermesHubOrigin('https://nousresearch.github.io')).toBe(false)
    expect(isHermesHubOrigin('null')).toBe(false)
    expect(isHermesHubOrigin('')).toBe(false)
    expect(isHermesHubOrigin(null)).toBe(false)
    expect(isHermesHubOrigin(undefined)).toBe(false)
    expect(isHermesHubOrigin('https://hermes-agent.nousresearch.com.evil.example')).toBe(false)
    expect(isHermesHubOrigin('https://evil.example')).toBe(false)
    expect(isHermesHubOrigin('file://')).toBe(false)
  })

  it('delegates only http/https/mailto external URLs', () => {
    expect(isHermesHubExternalUrl('https://github.com/NousResearch/hermes-agent')).toBe(true)
    expect(isHermesHubExternalUrl('http://example.com/docs')).toBe(true)
    expect(isHermesHubExternalUrl('mailto:support@example.com')).toBe(true)

    expect(isHermesHubExternalUrl('file:///etc/passwd')).toBe(false)
    expect(isHermesHubExternalUrl('javascript:alert(1)')).toBe(false)
    expect(isHermesHubExternalUrl('hermes://internal')).toBe(false)
    expect(isHermesHubExternalUrl('not a url')).toBe(false)
  })

  it('denies clipboard-write for disabled hub origins and all other frames', () => {
    expect(isHermesHubClipboardWrite(HERMES_HUB_ORIGIN)).toBe(false)
    expect(isHermesHubClipboardWrite(HERMES_HUB_FALLBACK_ORIGIN)).toBe(false)
    expect(isHermesHubClipboardWrite('https://hermes-agent.nousresearch.com')).toBe(false)
    expect(isHermesHubClipboardWrite('https://nousresearch.github.io')).toBe(false)
    expect(isHermesHubClipboardWrite('null')).toBe(false)
    expect(isHermesHubClipboardWrite('https://artifact-preview.invalid')).toBe(false)
    expect(isHermesHubClipboardWrite(null)).toBe(false)
  })
})

describe('createWindowOpenHandler trusted-hub delegation', () => {
  const baseDetails = { url: 'https://github.com/NousResearch/hermes-agent' }

  it('still denies artifact frames (opaque origin) with NO external open', () => {
    const openExternalUrl = vi.fn()

    const handler = createWindowOpenHandler(undefined, {
      getOpenerOrigin: () => 'null',
      openExternalUrl
    })

    expect(handler(baseDetails)).toEqual({ action: 'deny' })
    expect(openExternalUrl).not.toHaveBeenCalled()
  })

  it('does not delegate window.open from disabled hub origins', () => {
    const openExternalUrl = vi.fn()

    for (const origin of [
      HERMES_HUB_ORIGIN,
      HERMES_HUB_FALLBACK_ORIGIN,
      'https://hermes-agent.nousresearch.com',
      'https://nousresearch.github.io'
    ]) {
      const handler = createWindowOpenHandler(undefined, {
        getOpenerOrigin: () => origin,
        openExternalUrl
      })

      expect(handler(baseDetails)).toEqual({ action: 'deny' })
    }

    expect(openExternalUrl).not.toHaveBeenCalled()
  })

  it('never delegates file:// or unknown schemes from a hub-origin opener', () => {
    const openExternalUrl = vi.fn()

    const handler = createWindowOpenHandler(undefined, {
      getOpenerOrigin: () => HERMES_HUB_ORIGIN,
      openExternalUrl
    })

    expect(handler({ url: 'file:///C:/x.html' })).toEqual({ action: 'deny' })
    expect(handler({ url: 'javascript:alert(1)' })).toEqual({ action: 'deny' })
    expect(handler({ url: 'not a url' })).toEqual({ action: 'deny' })
    expect(openExternalUrl).not.toHaveBeenCalled()
  })

  it('never delegates when the opener origin is not exactly the hub', () => {
    const openExternalUrl = vi.fn()

    const handler = createWindowOpenHandler(undefined, {
      getOpenerOrigin: () => 'https://hermes-agent.nousresearch.com.evil.example',
      openExternalUrl
    })

    expect(handler(baseDetails)).toEqual({ action: 'deny' })
    expect(openExternalUrl).not.toHaveBeenCalled()
  })

  it('a throwing opener probe or external open stays deny-only', () => {
    const openExternalUrl = vi.fn(() => {
      throw new Error('boom')
    })

    const throwingProbe = createWindowOpenHandler(undefined, {
      getOpenerOrigin: () => {
        throw new Error('probe failed')
      },
      openExternalUrl
    })

    expect(throwingProbe(baseDetails)).toEqual({ action: 'deny' })
    expect(openExternalUrl).not.toHaveBeenCalled()

    const throwingOpen = createWindowOpenHandler(undefined, {
      getOpenerOrigin: () => HERMES_HUB_ORIGIN,
      openExternalUrl
    })

    expect(throwingOpen(baseDetails)).toEqual({ action: 'deny' })
  })

  it('a throwing logging observer cannot change the deny decision', () => {
    const openExternalUrl = vi.fn()

    const handler = createWindowOpenHandler(
      () => {
        throw new Error('log failed')
      },
      { getOpenerOrigin: () => HERMES_HUB_ORIGIN, openExternalUrl }
    )

    expect(handler(baseDetails)).toEqual({ action: 'deny' })
    expect(openExternalUrl).not.toHaveBeenCalled()
  })

  it('without trusted options the handler is side-effect-free deny (CVE-2026-70608 posture)', () => {
    const handler = createWindowOpenHandler()

    expect(handler({ url: 'https://anything.example' })).toEqual({ action: 'deny' })
  })
})

describe('describeDeniedUrl', () => {
  it('logs origin only, never the full URL', () => {
    expect(describeDeniedUrl('https://example.com/path?token=secret')).toBe('https://example.com')
    expect(describeDeniedUrl('data:text/html,foo')).toBe('data:')
    expect(describeDeniedUrl('not a url')).toBe('<unparseable>')
  })
})
