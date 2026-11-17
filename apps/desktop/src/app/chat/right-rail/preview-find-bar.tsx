import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n'

export interface PreviewFindGuest extends HTMLElement {
  findInPage: (text: string, options?: { forward?: boolean; findNext?: boolean }) => number
  stopFindInPage: (action: 'clearSelection') => void
}

interface MatchResult {
  activeMatchOrdinal: number
  matches: number
  requestId: number
}

export function PreviewFindBar({ guest, onClose }: { guest: PreviewFindGuest; onClose: () => void }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [match, setMatch] = useState<MatchResult | null>(null)
  const request = useRef<number | undefined>(undefined)
  const label = t.keybinds.actions['view.findInPage']

  useEffect(() => {
    const found = (event: Event) => {
      const result = (event as Event & { result: MatchResult }).result

      if (result && result.requestId === request.current) {
        setMatch(result)
      }
    }

    guest.addEventListener('found-in-page', found)

    return () => {
      guest.removeEventListener('found-in-page', found)

      if (guest.isConnected) {
        try {
          guest.stopFindInPage('clearSelection')
        } catch {
          // The guest may have detached during navigation.
        }
      }
    }
  }, [guest])

  const search = (value: string, forward = true, repeat = false) => {
    try {
      if (value) {
        // The webview API starts a search with true and advances it with false.
        request.current = guest.findInPage(value, { findNext: !repeat, forward })
      } else {
        request.current = undefined
        guest.stopFindInPage('clearSelection')
      }
    } catch {
      request.current = undefined
      setMatch(null)
    }
  }

  return (
    <div
      aria-label={label}
      className="aro-browser-find-bar flex shrink-0 items-center gap-1 border-b border-aro-line px-2 py-1"
      role="search"
    >
      <Input
        aria-label={label}
        autoFocus
        onChange={event => {
          const value = event.currentTarget.value
          setQuery(value)
          setMatch(null)
          search(value)
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) {
            return
          }

          if (event.key === 'Escape') {
            event.stopPropagation()
            onClose()
          }

          if (event.key === 'Enter') {
            event.preventDefault()
            search(query, !event.shiftKey, true)
          }
        }}
        placeholder={label}
        size="xs"
        type="search"
        value={query}
      />
      <span aria-live="polite" className="shrink-0 text-xs tabular-nums text-aro-ink-3">
        {match ? `${match.activeMatchOrdinal}/${match.matches}` : ''}
      </span>
      <Button
        aria-label={t.findInPage.previous}
        disabled={!query}
        onClick={() => search(query, false, true)}
        size="icon-xs"
        variant="ghost"
      >
        <Codicon name="chevron-up" />
      </Button>
      <Button
        aria-label={t.findInPage.next}
        disabled={!query}
        onClick={() => search(query, true, true)}
        size="icon-xs"
        variant="ghost"
      >
        <Codicon name="chevron-down" />
      </Button>
      <Button aria-label={t.common.close} onClick={onClose} size="icon-xs" variant="ghost">
        <Codicon name="close" />
      </Button>
    </div>
  )
}
