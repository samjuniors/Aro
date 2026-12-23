import { describe, expect, it } from 'vitest'

import { aroApi, AroGateway, getHermesConfigRecord } from './aro'

describe('aro barrel', () => {
  it('exports valid OLYQA client and config APIs', () => {
    expect(aroApi).toBeDefined()
    expect(AroGateway).toBeDefined()
    expect(typeof getHermesConfigRecord).toBe('function')
  })
})

