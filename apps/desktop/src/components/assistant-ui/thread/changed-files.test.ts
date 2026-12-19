import { describe, expect, it } from 'vitest'

import { deriveChangedFiles } from './changed-files'

const diff = ['--- a/app.js', '+++ b/app.js', '@@ -0,0 +1,2 @@', '+one', '+two'].join('\n')

const part = (toolResultMetadata: Record<string, unknown>) => ({
  type: 'tool-call',
  toolName: 'write_file',
  args: { path: '/w/app.js' },
  result: { success: true },
  toolResultMetadata
})

describe('deriveChangedFiles', () => {
  it('counts the capped preview when no full-diff stats came with it', () => {
    expect(deriveChangedFiles([part({ inline_diff: diff })])).toMatchObject([{ name: 'app.js', added: 2, removed: 0 }])
  })

  it('prefers the full-diff stats over the capped preview', () => {
    const files = deriveChangedFiles([part({ inline_diff: diff, diff_stats: { added: 140, removed: 3 } })])

    expect(files).toMatchObject([{ name: 'app.js', added: 140, removed: 3 }])
  })
})
