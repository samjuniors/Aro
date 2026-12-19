import type { ConfigFieldSchema, HermesConfigRecord } from '@/types/hermes'

import { configSubpageForField } from './config-subpages'
import { sectionFieldEntries, voiceFieldVisible } from './helpers'

/**
 * OLYQA-owned read-only presentation contract for backend-supported config fields.
 *
 * Keep the existing schema and config record authoritative. No values, tokens
 * or credential previews are copied into descriptors, and consumers must not
 * confuse "inferred from existing config" with backend-advertised support.
 */
export interface AroConfigSettingDescriptor {
  key: string
  section: string
  subpage?: string
  schema: ConfigFieldSchema
  schemaSource: 'backend' | 'existing-config' | 'stt-provider-bootstrap'
  scope: 'profile'
  visibility: 'visible' | 'inactive-capability' | 'explicit-deep-link'
}

export interface AroConfigSettingsContext {
  section: string
  subpage?: string
  schema: Record<string, ConfigFieldSchema>
  config: HermesConfigRecord
  /** An explicit search/deep-link must be able to reveal an inactive voice provider. */
  disclosedFields?: readonly string[]
}

/**
 * Build from the same curated keys + runtime schema used by ConfigSettings,
 * never from a second static list of controls. Missing/unset backend fields
 * stay out of the UI except for the existing STT provider bootstrap row.
 */
export function aroConfigSettingDescriptors({
  section,
  subpage,
  schema,
  config,
  disclosedFields = []
}: AroConfigSettingsContext): AroConfigSettingDescriptor[] {
  const disclosed = new Set(disclosedFields.filter(Boolean))

  return (sectionFieldEntries(schema, config).get(section) ?? [])
    .filter(([key]) => subpage === undefined || configSubpageForField(section, key) === subpage)
    .map(([key, field]): AroConfigSettingDescriptor => {
      const isVoiceVisible = section !== 'voice' || voiceFieldVisible(key, config)
      const explicit = !isVoiceVisible && disclosed.has(key)

      return {
        key,
        section,
        subpage: configSubpageForField(section, key),
        schema: field,
        schemaSource: Object.hasOwn(schema, key)
          ? 'backend'
          : key === 'stt.provider'
            ? 'stt-provider-bootstrap'
            : 'existing-config',
        scope: 'profile',
        visibility: isVoiceVisible ? 'visible' : explicit ? 'explicit-deep-link' : 'inactive-capability'
      }
    })
}

/** Only actual supported/selected controls (or an explicitly requested saved field) render. */
export const visibleAroConfigSettings = (descriptors: readonly AroConfigSettingDescriptor[]) =>
  descriptors.filter(descriptor => descriptor.visibility !== 'inactive-capability')
