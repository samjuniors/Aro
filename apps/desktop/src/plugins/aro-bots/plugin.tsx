/**
 * Aro Bot Mode — a "one chat per agent" roster for the Aro desktop.
 * Re-exports the canonical bot mode plugin under the native Aro namespace.
 */

// eslint-disable-next-line no-restricted-imports -- namespace alias of the in-tree bot mode plugin
export * from '../hermes-bots/plugin'
// eslint-disable-next-line no-restricted-imports -- namespace alias of the in-tree bot mode plugin
export { default } from '../hermes-bots/plugin'

