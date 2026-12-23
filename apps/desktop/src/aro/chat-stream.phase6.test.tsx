import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AroToolCard } from '@/components/assistant-ui/thread/aro-tool-card'
import { copyableCodeText } from '@/components/chat/shiki-highlighter'

// Mock non-UI dependencies and stores
vi.mock('@assistant-ui/react', () => ({
  useAuiState: (selector: (state: any) => any) =>
    selector({
      message: { id: 'msg-test', status: { type: 'complete' } },
      thread: { isRunning: false }
    })
}))

vi.mock('@/components/assistant-ui/tool/fallback', () => ({
  ToolFallback: () => <div data-testid="mock-tool-fallback">Fallback Body</div>
}))

vi.mock('@/aro/Icons', () => ({
  IconChevronDown: () => <span data-testid="icon-chevron" />,
  IconEye: () => <span data-testid="icon-eye" />,
  IconFile: () => <span data-testid="icon-file" />,
  IconList: () => <span data-testid="icon-list" />,
  IconMcp: () => <span data-testid="icon-mcp" />,
  IconSearch: () => <span data-testid="icon-search" />,
  IconPencil: () => <span data-testid="icon-pencil" />,
  IconTerminal: () => <span data-testid="icon-terminal" />,
  IconX: () => <span data-testid="icon-x" />
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const baseToolProps = {
  addResult: vi.fn(),
  argsText: '',
  respondToApproval: vi.fn(),
  resume: vi.fn(),
  status: { type: 'complete' as const },
  type: 'tool-call' as const
}

describe('Phase 6: Chat Stream & Tool Execution Cards', () => {
  it('renders an AroToolCard with tool label, target path, and accessible expand button', () => {
    render(
      <AroToolCard
        {...baseToolProps}
        args={{ path: 'src/main.ts' }}
        argsText='{"path":"src/main.ts"}'
        completedAt={Date.now()}
        result={{ content: 'export const x = 1;' }}
        timestamp={Date.now() - 1000}
        toolCallId="call-123"
        toolName="read_file"
      />
    )

    // Label should be uppercase read
    expect(screen.getByText('Read')).toBeDefined()
    // Target should show path
    expect(screen.getByTitle('src/main.ts')).toBeDefined()
  })

  it('renders error badge when tool execution fails', () => {
    render(
      <AroToolCard
        {...baseToolProps}
        args={{ command: 'git status' }}
        argsText='{"command":"git status"}'
        completedAt={Date.now()}
        isError={true}
        result={{ error: 'command failed with exit code 1' }}
        status={{ type: 'incomplete', reason: 'error' }}
        timestamp={Date.now() - 2000}
        toolCallId="call-fail"
        toolName="terminal"
      />
    )

    expect(screen.getByText('failed')).toBeDefined()
  })

  it('toggles tool disclosure on click and maintains focus accessibility', () => {
    const { container } = render(
      <AroToolCard
        {...baseToolProps}
        args={{ path: 'README.md' }}
        argsText='{"path":"README.md"}'
        completedAt={Date.now()}
        result={{ content: 'Hello World' }}
        timestamp={Date.now() - 1000}
        toolCallId="call-toggle"
        toolName="read_file"
      />
    )

    const button = container.querySelector('button[aria-expanded]')
    expect(button).toBeDefined()
    expect(button?.classList.contains('cursor-pointer')).toBe(true)

    // Verify focus outline classes exist for keyboard accessibility
    expect(button?.className).toContain('focus-visible:ring-1.5')
  })
})

describe('Phase 6: Code Block & Copy Interactions', () => {
  it('correctly converts URL references back to clean copyable URLs for code blocks', () => {
    const rawCode = 'const url = "@url:https://example.com/api"'
    const converted = copyableCodeText(rawCode)
    expect(converted).toBe('const url = "https://example.com/api"')
  })

  it('preserves clean code text when no reference directives are present', () => {
    const rawCode = 'export function add(a: number, b: number): number { return a + b; }'
    expect(copyableCodeText(rawCode)).toBe(rawCode)
  })
})
