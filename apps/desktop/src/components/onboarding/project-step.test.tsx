import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $projectTree } from '@/store/projects'

import { ProjectStep } from './project-step'

afterEach(() => {
  cleanup()
  $projectTree.set([])
  Reflect.deleteProperty(window, 'hermesDesktop')
})

const project = (id: string, path: string, isAuto = false) =>
  ({ id, label: id, path, isAuto, color: null, icon: null, repos: [], sessionCount: 0, previewSessions: [] }) as never

describe('ProjectStep', () => {
  it('lists saved projects (not auto-discovered ones) and opens the picked one', () => {
    $projectTree.set([project('web', 'C:\\code\\web'), project('scan', 'C:\\code\\scan', true)])
    const onDone = vi.fn()
    render(<ProjectStep onDone={onDone} />)
    expect(screen.queryByText('scan')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /web/ }))
    expect(onDone).toHaveBeenCalledWith('C:\\code\\web')
  })

  it('skips without a folder and hides clone when the shell cannot clone', () => {
    const onDone = vi.fn()
    render(<ProjectStep onDone={onDone} />)
    expect(screen.queryByRole('textbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Skip/ }))
    expect(onDone).toHaveBeenCalledWith(undefined)
  })

  it('clones a repository URL and opens the clone', async () => {
    const cloneRepository = vi.fn(async () => ({ path: 'C:\\code\\aro', repositoryName: 'aro' }))
    Object.assign(window, { hermesDesktop: { cloneRepository } })
    const onDone = vi.fn()
    render(<ProjectStep onDone={onDone} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'https://github.com/samjuniors/OLYQA' } })
    fireEvent.click(screen.getByRole('button', { name: 'Clone' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('C:\\code\\aro'))
    expect(cloneRepository).toHaveBeenCalledWith('https://github.com/samjuniors/OLYQA')
  })
})
