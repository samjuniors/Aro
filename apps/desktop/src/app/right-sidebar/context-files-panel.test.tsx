import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { ContextFileSource } from '@/types/hermes'

import { ContextFilesPanel } from './context-files-panel'

afterEach(cleanup)

const file = (label: string, status: string, loaded: boolean, est_tokens = 0): ContextFileSource => ({
  chars: est_tokens * 4,
  est_tokens,
  label,
  loaded,
  path: `/work/${label}`,
  status
})

describe('ContextFilesPanel', () => {
  it('shows each backend file with its own load verdict, explaining the ones that did not load', () => {
    render(
      <ContextFilesPanel
        files={[
          file('AGENTS.md', 'loaded', true, 2_400),
          file('CLAUDE.md', 'shadowed', false),
          file('SOUL.md', 'truncated', true, 9_000)
        ]}
      />
    )

    // Count follows the backend's `loaded` flag (truncated still loads), not a renderer re-derivation.
    expect(screen.getByText('2/3 loaded')).toBeTruthy()

    const shadowed = screen.getByText('CLAUDE.md').closest('li')!
    expect(shadowed.getAttribute('data-status')).toBe('shadowed')
    expect(shadowed.textContent).toContain('higher-priority instruction file wins')
    expect(shadowed.getAttribute('title')).toBe('/work/CLAUDE.md')

    const loaded = screen.getByText('AGENTS.md').closest('li')!
    expect(loaded.textContent).toContain('~2.4k')
    expect(loaded.textContent).not.toContain('Not loaded')

    expect(screen.getByText('SOUL.md').closest('li')!.textContent).toContain('Truncated')
  })

  it('says plainly when the session has no instruction files', () => {
    render(<ContextFilesPanel files={[]} />)

    expect(screen.getByText(/No AGENTS\.md, CLAUDE\.md or SOUL\.md found/)).toBeTruthy()
    expect(screen.queryByText(/loaded$/)).toBeNull()
  })
})
