import { atom } from 'nanostores'

import { persistBoolean, storedBoolean } from '@/lib/storage'

const KEY = 'aro.browser.showFullUrl'

export const $showFullBrowserUrl = atom(typeof window === 'undefined' || storedBoolean(KEY, true))

export function setShowFullBrowserUrl(show: boolean) {
  $showFullBrowserUrl.set(show)
  persistBoolean(KEY, show)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === KEY) {
      $showFullBrowserUrl.set(storedBoolean(KEY, true))
    }
  })
}
