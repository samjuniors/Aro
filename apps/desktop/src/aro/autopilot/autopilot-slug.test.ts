import { describe, expect, it } from 'vitest'

import { freeSlug, projectSlug } from './autopilot'

describe('Autopilot project slugs', () => {
  it('numbers a slug that is taken, and never reuses the default board', () => {
    expect(freeSlug(projectSlug('My App'), ['my-app'])).toBe('my-app-2')
    expect(freeSlug(projectSlug('Default'), [])).toBe('default-2')
    expect(freeSlug(projectSlug('Проект'), ['project', 'project-2'])).toBe('project-3')
    expect(freeSlug('fresh', ['other'])).toBe('fresh')
  })
})
