import { describe, expect, it } from 'vitest'

import { aroConfigSettingDescriptors, visibleAroConfigSettings } from './dynamic-config-settings'

describe('OLYQA dynamic config settings descriptors', () => {
  it('uses backend schema instead of manufacturing unsupported controls', () => {
    const result = aroConfigSettingDescriptors({
      section: 'safety',
      subpage: 'approvals',
      config: { approvals: { mode: 'ask', timeout: 60 } },
      schema: { 'approvals.mode': { type: 'select', options: ['ask', 'deny'] } }
    })

    expect(result.map(item => item.key)).toEqual(['approvals.mode', 'approvals.timeout'])
    expect(result.map(item => item.schemaSource)).toEqual(['backend', 'existing-config'])
    expect(result.every(item => item.scope === 'profile')).toBe(true)
    expect(result.every(item => item.visibility === 'visible')).toBe(true)
    expect(result.every(item => !Object.hasOwn(item, 'value'))).toBe(true)
  })

  it('keeps unset STT provider selectable without guessing the active provider', () => {
    const result = aroConfigSettingDescriptors({
      section: 'voice',
      subpage: 'transcription',
      config: { stt: { enabled: true, local: { model: 'private-model' } } },
      schema: {}
    })

    expect(result.find(item => item.key === 'stt.provider')).toMatchObject({
      schemaSource: 'stt-provider-bootstrap',
      visibility: 'visible',
      subpage: 'transcription'
    })
    expect(visibleAroConfigSettings(result).some(item => item.key === 'stt.local.model')).toBe(false)
  })

  it('reveals only the selected voice engine unless a saved field was explicitly requested', () => {
    const args = {
      section: 'voice',
      config: {
        tts: { provider: 'edge', edge: { voice: 'Ava' }, openai: { voice: 'Echo' } }
      },
      schema: {}
    }

    const descriptors = aroConfigSettingDescriptors(args)
    expect(visibleAroConfigSettings(descriptors).map(item => item.key)).toContain('tts.edge.voice')
    expect(visibleAroConfigSettings(descriptors).map(item => item.key)).not.toContain('tts.openai.voice')

    const requested = aroConfigSettingDescriptors({ ...args, disclosedFields: ['tts.openai.voice'] })
    const dormant = requested.find(item => item.key === 'tts.openai.voice')
    expect(dormant?.visibility).toBe('explicit-deep-link')
    expect(visibleAroConfigSettings(requested)).toContainEqual(dormant)
    expect(visibleAroConfigSettings(requested).some(item => item.key === 'tts.openai.model')).toBe(false)
  })

  it('never includes private config values in searchable metadata or descriptors', () => {
    const secret = 'sensitive-credential-sentinel'

    const descriptors = aroConfigSettingDescriptors({
      section: 'workspace',
      config: { terminal: { cwd: '/tmp', env_passthrough: [secret] } },
      schema: {}
    })

    expect(JSON.stringify(descriptors)).not.toContain(secret)
    expect(descriptors.every(item => typeof item.key === 'string' && item.scope === 'profile')).toBe(true)
  })

  it('maps routed fields only to their actual subpage, without cross-section leakage', () => {
    const descriptors = aroConfigSettingDescriptors({
      section: 'memory',
      subpage: 'context',
      config: { memory: { memory_enabled: true }, compression: { target_ratio: 0.4 } },
      schema: {}
    })

    expect(descriptors.map(item => item.key)).toEqual(['compression.target_ratio'])
  })
})
