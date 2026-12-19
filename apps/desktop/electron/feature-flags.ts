/**
 * Launch flag that turns on OLYQA Cloud (sign-in and the gateway route) in an
 * installed build. Off by default: OLYQA is local-first and OLYQA Cloud is not part
 * of the beta.2 release. Development builds always have it.
 */
export const ARO_CLOUD_FLAG = '--aro-cloud'

const featureFlags = {
  /** Local-models GUI surfaces (settings pane, pickers, statusbar, tips). OLYQA is
   *  local-first, so they are on everywhere; the local runtime supports Linux too. */
  localModels: () => true,
  /** OLYQA Cloud sign-in and gateway settings in a packaged build (hidden, opt-in). */
  aroCloud: ({ argv }) => argv.includes(ARO_CLOUD_FLAG)
} satisfies Record<string, (args: FeatureFlagInput) => boolean>

export type FeatureFlags = { [K in keyof typeof featureFlags]: boolean }

export function isCanaryTag(tag: string | null | undefined): boolean {
  return /\+canary\.20\d{6}T\d{6}Z$/.test(tag || '')
}

export interface FeatureFlagInput {
  /** desktop launch flags */
  argv: readonly string[]
  /** Whether this artifact is a canary-channel build. */
  canary: boolean
}

export function resolveFeatureFlags(input: FeatureFlagInput): FeatureFlags {
  return Object.fromEntries(Object.entries(featureFlags).map(([k, v]) => [k, v(input)])) as FeatureFlags
}
