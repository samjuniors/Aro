import { waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { $petOverlayActive, popInPet, popOutPet } from './pet-overlay'

const bounds = { height: 60, width: 60, x: 10, y: 10 }

afterEach(() => {
  popInPet()
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('restores the in-window Companion after a failed pop-out and allows a retry', async () => {
  const open = vi
    .fn()
    .mockRejectedValueOnce(new Error('Native window could not open'))
    .mockResolvedValueOnce({ ok: true, bounds })

  vi.stubGlobal('hermesDesktop', { petOverlay: { open, close: vi.fn(), pushState: vi.fn() } })

  popOutPet(bounds)
  expect($petOverlayActive.get()).toBe(true)

  await waitFor(() => expect($petOverlayActive.get()).toBe(false))

  popOutPet(bounds)
  expect(open).toHaveBeenCalledTimes(2)
  expect($petOverlayActive.get()).toBe(true)
})
