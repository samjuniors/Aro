import { useStore } from '@nanostores/react'
import { useEffect, useState } from 'react'

import { getLogs, type ProfileScope, profileScopeKey } from '@/hermes'
import { startCompletionPoll } from '@/lib/completion-poll'
import { $activeGatewayProfile } from '@/store/profile'

export const LOG_POLL_MS = 2000

// Current banner: `<asctime> ===== starting …`; files written before it use `===== [<time>] starting …`.
const STDIO_MARKER_RE = /^(?:\d{4}-\d{2}-\d{2} [\d:,]+ )?===== (?:\[.*\] )?starting MCP server '(.+)' =====$/

export function filterStdioSections(lines: string[], server: string): string[] {
  const out: string[] = []
  let inSection = false

  for (const line of lines) {
    const marker = STDIO_MARKER_RE.exec(line.trim())

    if (marker) {
      inSection = marker[1] === server
    }

    if (inSection) {
      out.push(line)
    }
  }

  return out
}

export type McpLogSource = 'agent' | 'stdio'

export function useMcpLogLines(server: null | string, source: McpLogSource, profile?: ProfileScope): null | string[] {
  const [lines, setLines] = useState<null | string[]>(null)
  const activeProfile = useStore($activeGatewayProfile)
  const scopeKey = profile != null ? profileScopeKey(profile) : activeProfile

  useEffect(() => {
    setLines(null)

    return startCompletionPoll({
      delayMs: LOG_POLL_MS,
      poll: async () => {
        const response =
          source === 'stdio'
            ? await getLogs({ file: 'mcp', lines: 500 }, profile)
            : await getLogs({ file: 'agent', lines: 300, search: server ?? 'mcp' }, profile)

        return source === 'stdio' && server ? filterStdioSections(response.lines, server) : response.lines
      },
      publish: setLines
    })
  }, [server, source, scopeKey, profile])

  return lines
}
