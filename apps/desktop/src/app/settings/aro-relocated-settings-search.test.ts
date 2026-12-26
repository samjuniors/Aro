// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { SETTING_IDS, settingDefinition, settingElementId } from './settings-manifest'
import { settingsSearchTargetQuery } from './settings-search'

describe('relocated OLYQA settings deep links', () => {
  it('routes Git preferences to Workspace → Projects', () => {
    const setting = SETTING_IDS.workspace.gitMergeStrategy
    expect(settingDefinition('config:workspace', setting)?.subpage).toBe('projects')

    const query = new URLSearchParams(
      settingsSearchTargetQuery({
        view: 'config:workspace',
        setting
      })
    )

    expect(query.get('page')).toBe('projects')
    expect(query.get('setting')).toBe(setting)
    expect(settingElementId(setting)).toBe('setting-field-workspace.git-merge-strategy')
  })

  it('routes developer disclosures to Advanced → Desktop', () => {
    for (const setting of [SETTING_IDS.advanced.experimentalFeatures, SETTING_IDS.advanced.aroTools]) {
      expect(settingDefinition('config:advanced', setting)?.subpage).toBe('desktop')

      const query = new URLSearchParams(
        settingsSearchTargetQuery({
          view: 'config:advanced',
          setting
        })
      )

      expect(query.get('page')).toBe('desktop')
      expect(query.get('setting')).toBe(setting)
    }
  })
})
