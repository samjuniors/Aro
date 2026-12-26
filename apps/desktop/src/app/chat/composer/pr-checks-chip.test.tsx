import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { HermesPrChecks } from '@/global'
import { $prChecksByCwd } from '@/store/pr-checks'

import { PrChecksChip } from './pr-checks-chip'

const pr = { branch: 'b', draft: false, number: 7, state: 'open', title: 'Fix it', url: 'https://example.test/pr/7' }

const answer = (...buckets: string[]): HermesPrChecks => ({
  checks: buckets.map(bucket => ({
    bucket,
    name: `${bucket} job`,
    url: `https://example.test/${bucket}`,
    workflow: 'CI'
  })),
  pr
})

const bridge = (prChecks: () => Promise<HermesPrChecks | null>) => {
  const openExternal = vi.fn(async () => undefined)
  vi.stubGlobal('hermesDesktop', { git: { review: { prChecks } }, openExternal })

  return openExternal
}

afterEach(() => {
  cleanup()
  $prChecksByCwd.set({})
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('PrChecksChip', () => {
  it('puts the failed check first and opens its log', async () => {
    const openExternal = bridge(async () => answer('pass', 'fail'))
    render(<PrChecksChip busy={false} cwd="/r" />)
    fireEvent.click(await screen.findByRole('button', { name: /#7.*1 failed.*1 passed/ }))

    const jobs = screen.getAllByRole('button', { name: / job, / })
    expect(jobs.map(job => job.textContent)).toEqual(['fail job', 'pass job'])
    fireEvent.click(jobs[0])
    expect(openExternal).toHaveBeenCalledWith('https://example.test/fail')
  })

  it('follows running checks until they end, and keeps the last answer while GitHub is unreachable', async () => {
    vi.useFakeTimers()
    const ask = vi.fn<() => Promise<HermesPrChecks | null>>(async () => answer('pending'))
    bridge(ask)
    render(<PrChecksChip busy={false} cwd="/r" />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByRole('button').getAttribute('aria-label')).toContain('1 running')

    ask.mockResolvedValueOnce(null)
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect(screen.getByRole('button').getAttribute('aria-label')).toContain('1 running')

    ask.mockResolvedValue(answer('pass'))
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect(screen.getByRole('button').getAttribute('aria-label')).toContain('1 passed')
  })
})
