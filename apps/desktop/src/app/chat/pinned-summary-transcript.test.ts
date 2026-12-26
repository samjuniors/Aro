import { describe, expect, it } from 'vitest'

import type { ChatMessage } from '@/lib/chat-messages'

import { transcriptItems } from './pinned-summary-transcript'

const message = (value: Partial<ChatMessage>) => ({ id: 'm', parts: [], role: 'assistant', ...value }) as ChatMessage
const text = (value: string) => message({ parts: [{ text: value, type: 'text' }] })

const tool = (toolName: string, args: object, result: unknown) =>
  message({ parts: [{ args, result, toolCallId: toolName, toolName, type: 'tool-call' } as never] })

describe('transcriptItems', () => {
  it('separates pull requests from links and skips addresses inside code', () => {
    const items = transcriptItems([
      text('See https://example.com/docs and https://github.com/acme/app/pull/12/files.'),
      text('Again https://github.com/acme/app/pull/12\n```svg\n<svg xmlns="http://www.w3.org/2000/svg">\n```')
    ])

    expect(items.links).toEqual(['https://example.com/docs'])
    expect(items.pullRequests).toEqual([
      { number: 12, repo: 'acme/app', url: 'https://github.com/acme/app/pull/12' }
    ])
  })

  it('lists files the chat wrote or delivered, never ones only mentioned, failed or printed by a shell', () => {
    const items = transcriptItems([
      text('Maybe look at /tmp/imagined.pdf'),
      tool('terminal', { command: 'ls' }, { output: '/tmp/listed.pdf' }),
      tool('write_file', { path: 'denied.md' }, { error: 'no permission' }),
      tool('write_file', { path: 'notes.md' }, { bytes_written: 4 }),
      tool('write_file', { path: 'app.ts' }, { bytes_written: 4 }),
      text('[report](#media:%2Ftmp%2Freport.pdf) ![shot](#media:%2Ftmp%2Fshot.png)')
    ])

    expect(items.documents).toEqual(['/tmp/report.pdf', 'notes.md'])
    expect(items.images).toEqual(['/tmp/shot.png'])
  })

  it('reads the question and answer back out of a finished /btw', () => {
    const { sideQuestions } = transcriptItems([
      message({
        id: 'btw-complete-t1',
        parts: [{ text: '[btw "what is "x"?" (t1)]\nA variable.\nReally.', type: 'text' }],
        role: 'system'
      })
    ])

    expect(sideQuestions).toEqual([{ answer: 'A variable.\nReally.', id: 'btw-complete-t1', question: 'what is "x"?' }])
  })
})
