import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useMotionReduced } from './use-motion-reduced'

describe('useMotionReduced', () => {
  afterEach(() => document.documentElement.removeAttribute('data-motion'))

  it('follows the in-app Motion preference live, not only the OS setting', async () => {
    const { result } = renderHook(() => useMotionReduced())

    expect(result.current).toBe(false)

    await act(async () => {
      document.documentElement.dataset.motion = 'reduced'
      await Promise.resolve()
    })

    expect(result.current).toBe(true)

    await act(async () => {
      document.documentElement.dataset.motion = 'full'
      await Promise.resolve()
    })

    expect(result.current).toBe(false)
  })
})
