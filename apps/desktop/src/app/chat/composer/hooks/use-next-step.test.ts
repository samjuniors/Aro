import { renderHook } from '@testing-library/react'
import { atom } from 'nanostores'
import { afterEach, describe, expect, it, vi } from 'vitest'

const requestNextStep = vi.fn(async () => undefined)

vi.mock('@/store/next-step', async importOriginal => ({
  ...(await importOriginal<object>()),
  requestNextStep: (...args: unknown[]) => requestNextStep(...(args as []))
}))

const { $nextSteps } = await import('@/store/next-step')
const { useNextStep } = await import('./use-next-step')

const messages = atom([
  { id: 'u', role: 'user' as const, parts: [{ type: 'text' as const, text: 'Fix the bug' }] },
  { id: 'a', role: 'assistant' as const, parts: [{ type: 'text' as const, text: 'Fixed it.' }] }
])

afterEach(() => requestNextStep.mockClear())

describe('useNextStep', () => {
  it('asks once when a turn ends and clears when the next starts', () => {
    const { rerender, result } = renderHook(({ busy }) => useNextStep('s1', busy, messages as never), {
      initialProps: { busy: false }
    })

    expect(requestNextStep).not.toHaveBeenCalled()
    rerender({ busy: true })
    rerender({ busy: false })
    expect(requestNextStep).toHaveBeenCalledWith('s1', 'Fix the bug', 'Fixed it.')

    $nextSteps.setKey('s1', 'Run the tests')
    rerender({ busy: false })
    expect(result.current).toBe('Run the tests')

    rerender({ busy: true })
    expect(result.current).toBe('')
    expect(requestNextStep).toHaveBeenCalledTimes(1)
  })
})
