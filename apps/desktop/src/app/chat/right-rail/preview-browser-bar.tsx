/**
 * BROWSER BAR: back / forward / reload / address / pop-out (or pop-in) for a
 * URL preview.
 *
 * The Browser tab had no way to move: no history, and the only address on
 * screen was a read-only label. Every other embedded browser (VS Code's Simple
 * Browser included) puts those four controls in one row above the page, so this
 * does too — and it sits with the page it drives rather than on the zone strip,
 * which is shared with every other tab.
 *
 * Page tools belong in this bar's menu, beside the address they act on.
 */

import './preview-browser-bar.css'

import { useStore } from '@nanostores/react'
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useInRouterContext } from 'react-router'

import { ActionsMenu, renderActionItem } from '@/components/ui/actions-menu'
import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import { CopyButton } from '@/components/ui/copy-button'
import { Input } from '@/components/ui/input'
import { PaneStripGlyph } from '@/components/ui/pane-tab'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { isSubmitEnter } from '@/lib/ime'
import { ANNOTATE_BLUE } from '@/lib/preview-annotate'
import { cn } from '@/lib/utils'
import { $showFullBrowserUrl } from '@/store/browser-full-url'
import { isBrowserWindow } from '@/store/windows'

import type { PreviewBrowserTools } from './use-preview-browser-tools'

interface PreviewBrowserBarProps {
  addressRef?: RefObject<HTMLInputElement | null>
  annotateMode?: boolean
  canGoBack: boolean
  canGoForward: boolean
  commentCount?: number
  consoleOpen: boolean
  devToolsOpen: boolean
  loading: boolean
  onBack: () => void
  /** The pane's Close — the one visible way out of a full-width Browser. */
  onClose?: () => void
  onFind?: () => void
  onFlushComments?: () => void
  onForward: () => void
  onNavigate: (url: string) => void
  onOpenExternal?: () => void
  onPopIn?: () => void
  onPopOut?: () => void
  onReload: () => void
  onStop: () => void
  onToggleAnnotate?: () => void
  onToggleConsole: () => void
  onToggleDevTools: () => void
  pageTools?: PreviewBrowserTools
  /** The page's CURRENT address (it moves as the user navigates), not the
   *  target the tab was opened with. */
  url: string
}

/**
 * What the user typed, as something a webview can load — or `null` if it isn't
 * loadable. A bare host is the common case in an address bar, and here it is
 * usually a dev server, so loopback gets `http` (nothing is listening on 443
 * and there's no certificate) and anything else gets `https`.
 *
 * The blocklist is deliberately narrow: `javascript:` and `data:` execute in
 * the guest partition rather than navigating it, so an address bar is not the
 * place to reach them. Everything a browser normally loads — including
 * `about:blank` and `file://` — goes through, because this IS a browser and
 * the person typing already owns the machine it runs on.
 */
export function normalizePreviewAddress(value: string): null | string {
  const address = value.trim()

  if (!address) {
    return null
  }

  // `://`, not a leading-scheme regex: `localhost:5173` and `example.com:8080`
  // both match `scheme:` and would be read as an unknown protocol instead of a
  // host and a port. `about:blank` has no `://` either, hence the explicit
  // scheme test before the host guess.
  const scheme = /^(about|blob|chrome|data|devtools|file|ftp|https?|javascript|view-source):/i.exec(address)?.[1]
  const loopback = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:[/?#]|$)/i.test(address)
  const candidate = scheme ? address : `${loopback ? 'http' : 'https'}://${address}`

  // Script-bearing schemes run INSIDE the page the user is looking at (or mint
  // a document with an attacker-chosen body) — that's injection wearing a
  // navigation's clothes, and no browser's address bar honors it either.
  if (scheme && /^(data|javascript)$/i.test(scheme)) {
    return null
  }

  // Chromium's URL parser escapes spaces in a host instead of refusing them, so a typed phrase would "load".
  if (!scheme && /\s/.test(address.split(/[/?#]/, 1)[0])) {
    return null
  }

  try {
    // A parse failure is the real filter for junk: `://broken`, `htp:/x`, and
    // half-typed nonsense all land here.
    new URL(candidate)

    return candidate
  } catch {
    return null
  }
}

/** Enter in the address bar: an address when it reads like one, otherwise a web search, as in every browser. */
export function resolveAddressInput(value: string): null | string {
  const text = value.trim()

  if (!text || /^(data|javascript):/i.test(text)) {
    return null
  }

  const address = /[.:/\s]/.test(text) || /^localhost$/i.test(text) ? normalizePreviewAddress(text) : null

  // A half-typed address is a typo to fix, not something to search for.
  if (!address && /^[a-z-]+:\/\//i.test(text)) {
    return null
  }

  return address ?? `https://duckduckgo.com/?q=${encodeURIComponent(text)}`
}

export function PreviewBrowserBar({
  addressRef,
  annotateMode = false,
  canGoBack,
  canGoForward,
  commentCount = 0,
  consoleOpen,
  devToolsOpen,
  loading,
  onBack,
  onClose,
  onFind,
  onFlushComments,
  onForward,
  onNavigate,
  onOpenExternal,
  onPopIn,
  onPopOut,
  onReload,
  onStop,
  onToggleAnnotate,
  onToggleConsole,
  onToggleDevTools,
  pageTools,
  url
}: PreviewBrowserBarProps) {
  const { t } = useI18n()
  const inRouter = useInRouterContext()
  const hasSettingsRoute = inRouter && !isBrowserWindow()
  const copy = t.preview.web
  const showFullUrl = useStore($showFullBrowserUrl)
  // Null while the field is idle, so the address tracks navigation on its own;
  // a string once the user takes it over, so typing survives a page load.
  const [draft, setDraft] = useState<null | string>(null)
  // The address we asked for and are still waiting on. Without it, committing
  // dropped the field straight back to `url` — the page you were LEAVING —
  // so every navigation flashed the old address before the new one arrived.
  const [pending, setPending] = useState<null | string>(null)
  const localFieldRef = useRef<HTMLInputElement>(null)
  const fieldRef = addressRef ?? localFieldRef
  const focusAddressOnClose = useRef(false)
  const openFindOnClose = useRef(false)
  const selectAddressOnFocus = useRef(false)
  // Only while the user is typing: a page that navigates itself is never the
  // user's mistake to flag.
  const invalid = draft !== null && draft.trim().length > 0 && !resolveAddressInput(draft)
  const blank = url === 'about:blank'
  const fullAddress = pending ?? (blank ? '' : url)

  const displayAddress = !showFullUrl && /^https?:\/\//i.test(fullAddress)
    ? URL.parse(fullAddress)?.host ?? fullAddress
    : fullAddress

  const shown = draft ?? displayAddress

  // The page moved (or a redirect landed somewhere else entirely), so the real
  // address supersedes what we asked for.
  useEffect(() => setPending(null), [url])
  useLayoutEffect(() => {
    if (selectAddressOnFocus.current) {
      selectAddressOnFocus.current = false
      fieldRef.current?.select()
    }
  }, [draft, fieldRef])

  const commit = (value: string) => {
    const address = resolveAddressInput(value)

    // Keep focus and the text: blurring would silently wipe what they typed.
    if (!address) {
      return
    }

    fieldRef.current?.blur()
    setDraft(null)
    setPending(address)
    onNavigate(address)
  }

  return (
    <div aria-label={copy.address} className="aro-browser-toolbar" role="toolbar">
      <div className="aro-browser-navigation">
        <PaneStripGlyph
          disabled={!canGoBack}
          icon={<Codicon name="arrow-left" size="0.8125rem" />}
          label={copy.goBack}
          onSelect={onBack}
        />
        <PaneStripGlyph
          disabled={!canGoForward}
          icon={<Codicon name="arrow-right" size="0.8125rem" />}
          label={copy.goForward}
          onSelect={onForward}
        />
        <PaneStripGlyph
          disabled={blank && !loading}
          icon={<Codicon name={loading ? 'close' : 'refresh'} size="0.8125rem" />}
          label={loading ? copy.stopLoading : copy.reload}
          onSelect={loading ? onStop : onReload}
        />
      </div>
      {/* The copy control lives INSIDE the field, on its right edge — the
          same pre-faded inline icon code blocks use, not a toolbar button.
          It copies what the field shows: on a remote gateway, that is the
          reach-resolved address. */}
      <div
        className="aro-browser-address"
        data-editing={draft !== null}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setDraft(null)
          }
        }}
      >
        {/* Progress lives IN the field, where the address it belongs to is. */}
        {loading && (
          <Codicon
            className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground"
            name="loading"
            size="0.75rem"
            spinning
          />
        )}
        <Input
          aria-invalid={invalid || undefined}
          aria-label={copy.address}
          className={cn('aro-browser-address-input', loading && 'pl-6')}
          inputMode="url"
          onChange={event => setDraft(event.target.value)}
          onFocus={event => {
            if (event.currentTarget.value === fullAddress) {
              event.currentTarget.select()
            } else {
              selectAddressOnFocus.current = true
            }

            setDraft(fullAddress)
          }}
          onKeyDown={event => {
            if (isSubmitEnter(event)) {
              commit(event.currentTarget.value)
            }

            if (event.key === 'Escape') {
              setDraft(null)
              event.currentTarget.blur()
            }
          }}
          placeholder={
            blank ? copy.addressPlaceholder : undefined
          }
          ref={fieldRef}
          size="xs"
          spellCheck={false}
          value={shown}
        />
        {!blank && (
          <CopyButton
            appearance="inline"
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded-control p-1"
            iconClassName="size-3"
            label={t.contextMenu.link.copyUrl}
            showLabel={false}
            text={draft ?? (fullAddress || url)}
          />
        )}
      </div>
      {onToggleAnnotate ? (
        <Tip label={annotateMode ? copy.annotateOn : copy.annotate} placement="toolbar">
          <Button
            aria-label={annotateMode ? copy.annotateOn : copy.annotate}
            aria-pressed={annotateMode}
            className="aro-browser-annotate"
            onClick={onToggleAnnotate}
            size="sm"
            variant="secondary"
          >
            <Codicon name="inspect" size="0.875rem" />
            <span>{annotateMode ? copy.commenting : copy.annotate}</span>
          </Button>
        </Tip>
      ) : null}
      {commentCount > 0 && onFlushComments ? (
        <button
          className="shrink-0 rounded-full px-2 py-0.5 text-aro-xs font-semibold text-white"
          onClick={onFlushComments}
          style={{ background: ANNOTATE_BLUE }}
          type="button"
        >
          {copy.addComments(commentCount)}
        </button>
      ) : null}
      {onPopIn ? (
        <PaneStripGlyph
          icon={<Codicon name="screen-normal" size="0.8125rem" />}
          label={t.preview.popIn}
          onSelect={onPopIn}
        />
      ) : onPopOut ? (
        <PaneStripGlyph
          icon={<Codicon name="empty-window" size="0.8125rem" />}
          label={t.preview.popOut}
          onSelect={onPopOut}
        />
      ) : onOpenExternal ? (
        <PaneStripGlyph
          icon={<Codicon name="link-external" size="0.8125rem" />}
          label={t.preview.openInBrowser}
          onSelect={onOpenExternal}
        />
      ) : null}
      <ActionsMenu
        ariaLabel={copy.browserOptions}
        contentClassName="aro-browser-options"
        items={kit => (
          <>
            {onFind && (
              <>
                {renderActionItem(kit, {
                  label: t.keybinds.actions['view.findInPage'],
                  disabled: blank || loading,
                  onSelect: () => {
                    openFindOnClose.current = true
                  }
                })}
                <kit.Separator />
              </>
            )}
            {pageTools ? (
              <>
                <div aria-label={copy.pageZoom} className="aro-browser-zoom" role="group">
                  <span className="aro-browser-zoom-label">{copy.pageZoom}</span>
                  <kit.Item
                    aria-label={t.desktop.zoomOut}
                    disabled={pageTools.zoomPercent <= 25}
                    onSelect={event => {
                      event.preventDefault()
                      pageTools.setZoom(pageTools.zoomPercent - 10)
                    }}
                  >
                    <Codicon name="remove" />
                  </kit.Item>
                  <kit.Item
                    aria-label={t.desktop.resetZoom}
                    onSelect={event => {
                      event.preventDefault()
                      pageTools.setZoom(100)
                    }}
                  >
                    {pageTools.zoomPercent}%
                  </kit.Item>
                  <kit.Item
                    aria-label={t.desktop.zoomIn}
                    disabled={pageTools.zoomPercent >= 300}
                    onSelect={event => {
                      event.preventDefault()
                      pageTools.setZoom(pageTools.zoomPercent + 10)
                    }}
                  >
                    <Codicon name="add" />
                  </kit.Item>
                </div>
                <kit.Sub>
                  <kit.SubTrigger>{copy.devicePreview}</kit.SubTrigger>
                  <kit.SubContent>
                    {(
                      [
                        ['full', copy.fullWidth],
                        ['mobile', copy.mobileViewport],
                        ['tablet', copy.tabletViewport]
                      ] as const
                    ).map(([viewport, label]) =>
                      renderActionItem(kit, {
                        icon: pageTools.viewport === viewport ? 'check' : undefined,
                        key: viewport,
                        label,
                        onSelect: () => pageTools.setViewport(viewport)
                      })
                    )}
                  </kit.SubContent>
                </kit.Sub>
                {renderActionItem(kit, {
                  disabled: pageTools.capturing || !url || url === 'about:blank',
                  icon: 'device-camera',
                  label: copy.capturePage,
                  onSelect: () => void pageTools.capture()
                })}
                <kit.Separator />
              </>
            ) : null}
            {renderActionItem(kit, {
              icon: 'terminal',
              label: consoleOpen ? copy.hideConsole : copy.showConsole,
              onSelect: onToggleConsole
            })}
            {renderActionItem(kit, {
              icon: 'bug',
              label: devToolsOpen ? copy.hideDevTools : copy.openDevTools,
              onSelect: onToggleDevTools
            })}
            {onOpenExternal
              ? renderActionItem(kit, {
                  icon: 'link-external',
                  label: t.preview.openInBrowser,
                  onSelect: onOpenExternal
                })
              : null}
            <kit.Separator />
            {renderActionItem(kit, {
              icon: 'link',
              label: copy.address,
              onSelect: () => {
                focusAddressOnClose.current = true
              }
            })}
            {onClose ? renderActionItem(kit, { icon: 'close', label: t.common.close, onSelect: onClose }) : null}
            {hasSettingsRoute && (
              <>
                <kit.Separator />
                <kit.Item asChild>
                  <Link to="/settings?tab=config:browser">{copy.settings}</Link>
                </kit.Item>
              </>
            )}
          </>
        )}
        onCloseAutoFocus={event => {
          if (openFindOnClose.current) {
            event.preventDefault()
            openFindOnClose.current = false
            onFind?.()

            return
          }

          if (focusAddressOnClose.current) {
            event.preventDefault()
            focusAddressOnClose.current = false
            fieldRef.current?.focus()
            fieldRef.current?.select()
          }
        }}
      >
        <Button aria-label={copy.browserOptions} className="aro-browser-options-trigger" size="icon-sm" variant="ghost">
          <Codicon name="ellipsis" />
        </Button>
      </ActionsMenu>
      {/* The last glyph is the way OUT: a Browser that filled the layout has
          no strip ✕ in reach, and the only other close is asking the agent
          (#92500). Same verb the tab carries — the pane routes it. */}
      {onClose && (
        <PaneStripGlyph icon={<Codicon name="close" size="0.8125rem" />} label={t.common.close} onSelect={onClose} />
      )}
    </div>
  )
}
