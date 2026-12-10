// Composer input latency — keystroke → next paint. Subsumes measure-latency,
// profile-typing, and leak-typing. This is the most-felt latency in a chat app
// (users type constantly) and nothing measured it against a baseline before.
//
// Each synthetic char records the time from dispatch to the first rAF after the
// composer mutates (a paint proxy). Metrics are p50/p95/p99 and the count of
// keystrokes that missed a 16ms frame.

import { SELECTORS, sleep } from '../lib/cdp.mjs'
import { percentile } from '../lib/stats.mjs'

const SEL = JSON.stringify(SELECTORS.composer)

// First VISIBLE composer: hidden ones (inactive tiles, the off-screen draft
// editor) can sit earlier in the DOM and silently refuse focus.
const FIND = `[...document.querySelectorAll(${SEL})].find(c => c.getClientRects().length > 0 && !c.closest('[inert],[aria-hidden="true"]'))`

// Re-resolved before every keystroke: the composer can be re-mounted (or lose
// focus to an overlay) mid-run, which used to silently drop every later sample.
const ARM = `
  (() => {
    const K = window.__KEY__
    const el = ${FIND}
    if (!el) return 'missing'
    if (el !== K.el) {
      if (K.el) K.remounts++
      K.obs.disconnect()
      K.obs.observe(el, { childList: true, subtree: true, characterData: true })
      K.el = el
    }
    if (document.activeElement !== el) {
      K.refocus++
      el.focus()
      const range = document.createRange()
      range.selectNodeContents(el)
      range.collapse(false)
      const sel = window.getSelection()
      sel.removeAllRanges()
      sel.addRange(range)
      if (document.activeElement !== el) {
        const r = el.getBoundingClientRect()
        return { x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2 }
      }
    }
    K.pending = performance.now()
    return 'ok'
  })()
`

const INSTALL = `
  (() => {
    if (!${FIND}) return false
    const K = (window.__KEY__ = { samples: [], pending: null, el: null, remounts: 0, refocus: 0 })
    K.obs = new MutationObserver(() => {
      const start = K.pending
      if (start === null) return
      K.pending = null
      requestAnimationFrame(() => K.samples.push(performance.now() - start))
    })
    return true
  })()
`

const CLEAR = `
  (() => {
    const el = window.__KEY__?.el
    if (el) { el.innerHTML = ''; el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' })) }
    window.__KEY__ && window.__KEY__.obs && window.__KEY__.obs.disconnect()
  })()
`

const SENTENCE =
  'the quick brown fox jumps over the lazy dog while typing into this composer, which should feel instant. '

export default {
  name: 'keystroke',
  tier: 'ci',
  description: 'Composer keystroke → paint latency while idle.',
  async run(cdp, opts = {}) {
    const chars = Number(opts.chars ?? 120)
    const cps = Number(opts.cps ?? 15)

    await cdp.send('Runtime.enable')

    const installed = await cdp.eval(INSTALL)

    if (!installed) {
      throw new Error(`composer not found (${SELECTORS.composer}); is a chat view open?`)
    }

    let text = ''

    while (text.length < chars) {
      text += SENTENCE
    }

    text = text.slice(0, chars)
    const intervalMs = Math.max(1, Math.round(1000 / cps))
    const start = Date.now()

    for (let i = 0; i < text.length; i++) {
      let armed = await cdp.eval(ARM)

      // Programmatic focus can be refused (e.g. window not foreground on
      // Windows); a real click focuses the way a user would. Retry once.
      if (armed && typeof armed === 'object') {
        for (const type of ['mousePressed', 'mouseReleased']) {
          await cdp.send('Input.dispatchMouseEvent', { type, x: armed.x, y: armed.y, button: 'left', clickCount: 1 })
        }

        armed = await cdp.eval(ARM)
      }

      if (armed !== 'ok') {
        throw new Error(`composer ${typeof armed === 'object' ? 'unfocusable' : armed} after ${i} keystrokes`)
      }

      await cdp.send('Input.dispatchKeyEvent', { type: 'char', text: text[i], unmodifiedText: text[i] })
      const wait = start + (i + 1) * intervalMs - Date.now()

      if (wait > 0) {
        await sleep(wait)
      }
    }

    await sleep(300)
    const { samples, remounts, refocus, landed } = await cdp.eval(
      `({ samples: window.__KEY__.samples, remounts: window.__KEY__.remounts, refocus: window.__KEY__.refocus, landed: (window.__KEY__.el?.textContent ?? '').length })`
    )
    await cdp.eval(CLEAR)

    const round = n => Math.round(n * 10) / 10

    return {
      metrics: {
        keystroke_p50_ms: round(percentile(samples, 0.5)),
        keystroke_p95_ms: round(percentile(samples, 0.95)),
        keystroke_p99_ms: round(percentile(samples, 0.99)),
        keystroke_slow_16: samples.filter(s => s > 16).length
      },
      detail: { n: samples.length, typed: text.length, landed, remounts, refocus }
    }
  }
}
