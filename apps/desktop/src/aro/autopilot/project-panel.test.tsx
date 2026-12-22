import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ContextSection } from '@/app/right-sidebar/context-section'

import { $autopilotEnabled, $autopilotProject } from './autopilot'
import { ThreadsSection } from './ThreadsSection'

vi.mock('@/api/plugins', () => ({ pluginRest: vi.fn(async () => ({ columns: [] })) }))

afterEach(() => {
  cleanup()
  $autopilotEnabled.set(false)
  $autopilotProject.set(null)
})

const show = (node: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)

describe('Autopilot project in the workspace panel', () => {
  it('leaves Threads and Context to the panel tab strip instead of drawing a second one', () => {
    $autopilotEnabled.set(true)
    $autopilotProject.set({ slug: 'web', description: 'Use pnpm' })

    show(<ThreadsSection />)

    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByText('Use pnpm')).toBeNull()
  })

  it('keeps the project instructions reachable in the Context tab', () => {
    $autopilotEnabled.set(true)
    $autopilotProject.set({ slug: 'web', description: 'Use pnpm' })

    show(<ContextSection />)

    expect(screen.getByText('Use pnpm')).toBeTruthy()
  })
})
