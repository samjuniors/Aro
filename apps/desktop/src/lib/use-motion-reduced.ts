import { useReducedMotion } from 'motion/react'
import { useSyncExternalStore } from 'react'

const subscribe = (notify: () => void) => {
  const observer = new MutationObserver(notify)

  observer.observe(document.documentElement, { attributeFilter: ['data-motion'], attributes: true })

  return () => observer.disconnect()
}

const appReduced = () => document.documentElement.dataset.motion === 'reduced'

/**
 * True when motion should be skipped: the OS asks for it (what motion's own
 * `useReducedMotion` reports) OR the in-app Motion preference is "reduced"
 * (`html[data-motion='reduced']`, DESIGN.md 3.7). The CSS clamp already honors
 * both; JS animations must too, which is why they use this hook.
 */
export function useMotionReduced(): boolean {
  const os = useReducedMotion()
  const app = useSyncExternalStore(subscribe, appReduced, () => false)

  return Boolean(os) || app
}
