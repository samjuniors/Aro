import { en } from './en'
import type { BundledLocale, Translations } from './types'

// Only English is in the startup bundle. The other catalogs were ~2 MB of
// eager JS; each now loads on first use (`resolveTranslations` triggers it and
// re-renders when it lands), showing English for that first moment.
const LOADERS: Record<Exclude<BundledLocale, 'en'>, () => Promise<Translations>> = {
  zh: () => import('./zh').then(m => m.zh),
  'zh-hant': () => import('./zh-hant').then(m => m.zhHant),
  ja: () => import('./ja').then(m => m.ja),
  ar: () => import('./ar').then(m => m.ar),
  ru: () => import('./ru').then(m => m.ru),
  fr: () => import('./fr').then(m => m.fr),
  de: () => import('./de').then(m => m.de),
  es: () => import('./es').then(m => m.es)
}

/** The catalogs compiled into the app. A locale that hasn't loaded yet holds
 *  English. Runtime-registered languages (plugin packs, backend
 *  `.desktop.yaml` packs) are NOT here — resolve through
 *  `resolveTranslations()` in `./registry`, which layers them over these. */
export const TRANSLATIONS: Record<BundledLocale, Translations> = {
  en,
  zh: en,
  'zh-hant': en,
  ja: en,
  ar: en,
  ru: en,
  fr: en,
  de: en,
  es: en
}

export const BUNDLED_LOCALES = Object.keys(TRANSLATIONS) as readonly BundledLocale[]

export function isBundledLocale(value: unknown): value is BundledLocale {
  return typeof value === 'string' && Object.hasOwn(TRANSLATIONS, value)
}

const pending = new Map<BundledLocale, Promise<Translations>>()

export function isBundledLocaleLoaded(id: BundledLocale): boolean {
  return id === 'en' || TRANSLATIONS[id] !== en
}

/** Load one bundled catalog into `TRANSLATIONS` (memoized). */
export function loadBundledLocale(id: BundledLocale): Promise<Translations> {
  if (id === 'en' || isBundledLocaleLoaded(id)) {
    return Promise.resolve(TRANSLATIONS[id])
  }

  let promise = pending.get(id)

  if (!promise) {
    promise = LOADERS[id]().then(
      catalog => (TRANSLATIONS[id] = catalog),
      error => {
        pending.delete(id) // allow a retry on the next resolve

        throw error
      }
    )
    pending.set(id, promise)
  }

  return promise
}

export function loadAllBundledLocales(): Promise<Translations[]> {
  return Promise.all(BUNDLED_LOCALES.map(loadBundledLocale))
}
