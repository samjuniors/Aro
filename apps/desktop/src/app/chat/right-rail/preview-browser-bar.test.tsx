import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $showFullBrowserUrl } from '@/store/browser-full-url'

import { normalizePreviewAddress, PreviewBrowserBar, resolveAddressInput } from './preview-browser-bar'

const baseProps = {
  canGoBack: false,
  canGoForward: false,
  consoleOpen: false,
  devToolsOpen: false,
  loading: false,
  onBack: vi.fn(),
  onForward: vi.fn(),
  onNavigate: vi.fn(),
  onPopOut: vi.fn(),
  onReload: vi.fn(),
  onStop: vi.fn(),
  onToggleConsole: vi.fn(),
  onToggleDevTools: vi.fn(),
  url: 'https://example.com'
}

function address(rendered: ReturnType<typeof render>) {
  return rendered.getByRole('textbox', { name: 'Address' }) as HTMLInputElement
}

const desktopWindow = window as unknown as { hermesDesktop?: Window['hermesDesktop'] }

function installBridge(writeClipboard: ReturnType<typeof vi.fn>) {
  desktopWindow.hermesDesktop = { writeClipboard } as unknown as Window['hermesDesktop']
}

afterEach(() => {
  cleanup()
  $showFullBrowserUrl.set(true)
  vi.clearAllMocks()
  delete desktopWindow.hermesDesktop
})

describe('normalizePreviewAddress', () => {
  it('passes through http and https URLs', () => {
    expect(normalizePreviewAddress('https://example.com/path')).toBe('https://example.com/path')
    expect(normalizePreviewAddress('http://localhost:3000/')).toBe('http://localhost:3000/')
  })

  it('gives a bare host https and a loopback host http', () => {
    expect(normalizePreviewAddress('example.com')).toBe('https://example.com')
    expect(normalizePreviewAddress('localhost:5173')).toBe('http://localhost:5173')
    expect(normalizePreviewAddress('127.0.0.1:8080/app')).toBe('http://127.0.0.1:8080/app')
  })

  it('rejects empty input', () => {
    expect(normalizePreviewAddress('')).toBeNull()
    expect(normalizePreviewAddress('   ')).toBeNull()
  })

  // This is a browser: the schemes a browser navigates to all work, and the
  // user already owns the machine, so `file://` is theirs to open.
  it('passes through the other schemes a browser can navigate', () => {
    expect(normalizePreviewAddress('about:blank')).toBe('about:blank')
    expect(normalizePreviewAddress('file:///etc/hosts')).toBe('file:///etc/hosts')
    expect(normalizePreviewAddress('view-source:https://example.com')).toBe('view-source:https://example.com')
  })

  // These EXECUTE in the guest partition instead of navigating it — an address
  // bar is not an eval box, and no shipping browser honors them here either.
  it('rejects script-bearing schemes', () => {
    expect(normalizePreviewAddress('javascript:alert(1)')).toBeNull()
    expect(normalizePreviewAddress('data:text/html,evil')).toBeNull()
    expect(normalizePreviewAddress('JavaScript:alert(1)')).toBeNull()
  })

  it('rejects strings that are not addresses at all', () => {
    expect(normalizePreviewAddress('://broken')).toBeNull()
    expect(normalizePreviewAddress('http://')).toBeNull()
    expect(normalizePreviewAddress('how to center a div')).toBeNull()
    expect(normalizePreviewAddress('example.com/a b')).toBe('https://example.com/a b')
  })

  it('trims whitespace before validating', () => {
    expect(normalizePreviewAddress('  https://example.com  ')).toBe('https://example.com')
  })
})

describe('PreviewBrowserBar', () => {
  it('shows the host at rest and restores the complete address while editing', () => {
    $showFullBrowserUrl.set(false)
    const url = 'https://example.com/path?q=term#section'
    const input = address(render(<PreviewBrowserBar {...baseProps} url={url} />))

    expect(input.value).toBe('example.com')
    fireEvent.focus(input)
    expect(input.value).toBe(url)
    expect(input.selectionEnd).toBe(url.length)
    fireEvent.blur(input)
    expect(input.value).toBe('example.com')
  })

  it('disables back and forward when there is no history', () => {
    const rendered = render(<PreviewBrowserBar {...baseProps} />)

    expect((rendered.getByRole('button', { name: 'Back' }) as HTMLButtonElement).disabled).toBe(true)
    expect((rendered.getByRole('button', { name: 'Forward' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it.each([
    ['Back', 'onBack'],
    ['Forward', 'onForward'],
    ['Reload page', 'onReload'],
    ['Pop out', 'onPopOut']
  ] as const)('fires %s', (label, handler) => {
    const spy = vi.fn()
    const rendered = render(<PreviewBrowserBar {...baseProps} canGoBack canGoForward {...{ [handler]: spy }} />)

    fireEvent.click(rendered.getByRole('button', { name: label }))

    expect(spy).toHaveBeenCalledOnce()
  })

  it('turns reload into stop while a page loads', () => {
    const onStop = vi.fn()
    const rendered = render(<PreviewBrowserBar {...baseProps} loading onStop={onStop} />)

    fireEvent.click(rendered.getByRole('button', { name: 'Stop loading' }))

    expect(onStop).toHaveBeenCalledOnce()
    expect(rendered.queryByRole('button', { name: 'Reload page' })).toBeNull()
  })

  it.each([
    ['best react tables', 'https://duckduckgo.com/?q=best%20react%20tables'],
    ['wikipedia', 'https://duckduckgo.com/?q=wikipedia'],
    ['what is node.js', 'https://duckduckgo.com/?q=what%20is%20node.js'],
    ['github.com', 'https://github.com'],
    ['localhost', 'http://localhost'],
    ['devbox:3000', 'https://devbox:3000'],
    ['javascript:alert(1)', null]
  ])('resolves %s like a browser', (typed, expected) => {
    expect(resolveAddressInput(typed)).toBe(expected)
  })

  it('closes the preview from the visible toolbar control', () => {
    const onClose = vi.fn()
    const rendered = render(<PreviewBrowserBar {...baseProps} onClose={onClose} />)

    fireEvent.click(rendered.getByRole('button', { name: 'Close' }))

    expect(onClose).toHaveBeenCalledOnce()
  })

  // #92500: the pane fills the layout with no strip ✕ in reach, so the bar's
  // close is not optional chrome — but embedders that never pass the verb
  // (the popped-out Browser shell) must not grow a dead button either.
  it('renders no close control when no close verb is supplied', () => {
    const rendered = render(<PreviewBrowserBar {...baseProps} />)

    expect(rendered.queryByRole('button', { name: 'Close' })).toBeNull()
  })

  it('toggles the console and DevTools, and labels them by current state', () => {
    const onToggleConsole = vi.fn()
    const onToggleDevTools = vi.fn()

    const rendered = render(
      <PreviewBrowserBar {...baseProps} onToggleConsole={onToggleConsole} onToggleDevTools={onToggleDevTools} />
    )

    fireEvent.pointerDown(rendered.getByRole('button', { name: 'Browser options' }), { button: 0, ctrlKey: false })
    fireEvent.click(screen.getByRole('menuitem', { name: 'Show preview console' }))
    fireEvent.pointerDown(rendered.getByRole('button', { name: 'Browser options' }), { button: 0, ctrlKey: false })
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open preview DevTools' }))

    expect(onToggleConsole).toHaveBeenCalledOnce()
    expect(onToggleDevTools).toHaveBeenCalledOnce()

    rendered.rerender(<PreviewBrowserBar {...baseProps} consoleOpen devToolsOpen />)

    fireEvent.pointerDown(rendered.getByRole('button', { name: 'Browser options' }), { button: 0, ctrlKey: false })
    expect(screen.getByRole('menuitem', { name: 'Hide preview console' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Hide preview DevTools' })).toBeTruthy()
  })

  it('shows the live url while idle and follows it as the page navigates', () => {
    const rendered = render(<PreviewBrowserBar {...baseProps} />)

    expect(address(rendered).value).toBe('https://example.com')

    rendered.rerender(<PreviewBrowserBar {...baseProps} url="https://example.com/next" />)

    expect(address(rendered).value).toBe('https://example.com/next')
  })

  // The page can navigate itself (redirect, pushState) while the user is
  // mid-address; their keystrokes must survive it.
  it('does not clobber the draft while the user is typing', () => {
    const rendered = render(<PreviewBrowserBar {...baseProps} />)
    const input = address(rendered)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'example.org/docs' } })
    rendered.rerender(<PreviewBrowserBar {...baseProps} url="https://example.com/redirected" />)

    expect(address(rendered).value).toBe('example.org/docs')
  })

  // Committing used to drop the field back to `url` — the page you were
  // LEAVING — so the address you typed flashed away and came back once the
  // load landed. What you asked for stays put until the page actually moves.
  it('normalizes and navigates on Enter, and holds the address it asked for', () => {
    const onNavigate = vi.fn()
    const rendered = render(<PreviewBrowserBar {...baseProps} onNavigate={onNavigate} />)
    const input = address(rendered)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'localhost:5173' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onNavigate).toHaveBeenCalledWith('http://localhost:5173')
    expect(address(rendered).value).toBe('http://localhost:5173')
  })

  // A redirect means the address you asked for is no longer the truth.
  it('releases the asked-for address once the page lands somewhere', () => {
    const rendered = render(<PreviewBrowserBar {...baseProps} />)
    const input = address(rendered)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'example.org' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    rendered.rerender(<PreviewBrowserBar {...baseProps} url="https://www.example.org/home" />)

    expect(address(rendered).value).toBe('https://www.example.org/home')
  })

  // Re-focusing mid-flight must offer what is on screen to edit, not resurrect
  // the address of the page being left behind.
  it('hands the in-flight address to the field on re-focus', () => {
    const rendered = render(<PreviewBrowserBar {...baseProps} />)
    const input = address(rendered)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'example.org' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.blur(input)
    fireEvent.focus(input)

    expect(address(rendered).value).toBe('https://example.org')
  })

  it('refuses to navigate to a script-bearing scheme and marks the field invalid', () => {
    const onNavigate = vi.fn()
    const rendered = render(<PreviewBrowserBar {...baseProps} onNavigate={onNavigate} />)
    const input = address(rendered)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'javascript:alert(1)' } })

    expect(address(rendered).getAttribute('aria-invalid')).toBe('true')

    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('navigates to about:blank like any other address', () => {
    const onNavigate = vi.fn()
    const rendered = render(<PreviewBrowserBar {...baseProps} onNavigate={onNavigate} />)
    const input = address(rendered)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'about:blank' } })

    expect(address(rendered).getAttribute('aria-invalid')).toBeNull()

    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onNavigate).toHaveBeenCalledWith('about:blank')
  })

  it('leaves an empty field unflagged', () => {
    const rendered = render(<PreviewBrowserBar {...baseProps} />)
    const input = address(rendered)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '' } })

    expect(address(rendered).getAttribute('aria-invalid')).toBeNull()
  })

  it('reverts the draft on Escape', () => {
    const onNavigate = vi.fn()
    const rendered = render(<PreviewBrowserBar {...baseProps} onNavigate={onNavigate} />)
    const input = address(rendered)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'example.org' } })
    fireEvent.keyDown(input, { key: 'Escape' })

    expect(onNavigate).not.toHaveBeenCalled()
    expect(address(rendered).value).toBe('https://example.com')
  })

  it('copies the new address after the page navigates', async () => {
    const writeClipboard = vi.fn().mockResolvedValue(undefined)

    installBridge(writeClipboard)
    const rendered = render(<PreviewBrowserBar {...baseProps} />)

    rendered.rerender(<PreviewBrowserBar {...baseProps} url="https://example.com/next" />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy URL' }))

    await waitFor(() => expect(writeClipboard).toHaveBeenCalledWith('https://example.com/next'))
  })

  it('copies the address being shown while navigation is pending', async () => {
    const writeClipboard = vi.fn().mockResolvedValue(undefined)
    installBridge(writeClipboard)
    const rendered = render(<PreviewBrowserBar {...baseProps} />)
    const input = address(rendered)
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'localhost:5173' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.click(rendered.getByRole('button', { name: 'Copy URL' }))

    await waitFor(() => expect(writeClipboard).toHaveBeenCalledWith(address(rendered).value))
  })

  it('preserves the displayed draft when focus moves to its copy control', async () => {
    const writeClipboard = vi.fn().mockResolvedValue(undefined)
    installBridge(writeClipboard)
    const rendered = render(<PreviewBrowserBar {...baseProps} />)
    const input = address(rendered)
    act(() => input.focus())
    fireEvent.change(input, { target: { value: 'example.org/draft' } })
    const copy = rendered.getByRole('button', { name: 'Copy URL' })
    act(() => copy.focus())
    fireEvent.click(copy)

    await waitFor(() => expect(writeClipboard).toHaveBeenCalledWith('example.org/draft'))
    act(() => rendered.getByRole('button', { name: 'Reload page' }).focus())
    expect(input.value).toBe(baseProps.url)
  })

  it('allows keyboard zoom and transfers menu focus to the address', async () => {
    const setZoom = vi.fn()

    const pageTools = {
      capture: vi.fn().mockResolvedValue(undefined),
      capturing: false,
      setViewport: vi.fn(),
      setZoom,
      syncZoom: vi.fn(),
      viewport: 'full' as const,
      zoomPercent: 100
    }

    const rendered = render(<PreviewBrowserBar {...baseProps} pageTools={pageTools} />)
    const trigger = rendered.getByRole('button', { name: 'Browser options' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const zoomOut = await screen.findByRole('menuitem', { name: 'Zoom out' })
    await waitFor(() => expect(zoomOut.ownerDocument.activeElement).toBe(zoomOut))
    fireEvent.keyDown(zoomOut, { key: 'Enter' })
    expect(setZoom).toHaveBeenCalledWith(90)
    expect(screen.getByRole('menu')).toBeTruthy()
    fireEvent.keyDown(zoomOut, { key: 'ArrowDown' })
    await waitFor(() =>
      expect(zoomOut.ownerDocument.activeElement).toBe(screen.getByRole('menuitem', { name: 'Reset zoom' }))
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Address' }))
    await waitFor(() => expect(trigger.ownerDocument.activeElement).toBe(address(rendered)))
    expect(address(rendered).selectionStart).toBe(0)
    expect(address(rendered).selectionEnd).toBe(baseProps.url.length)
  })

  it('shows Open in browser when only the external handler is provided', () => {
    const onOpenExternal = vi.fn()

    const rendered = render(<PreviewBrowserBar {...baseProps} onOpenExternal={onOpenExternal} onPopOut={undefined} />)

    expect(rendered.getByRole('button', { name: 'Open in browser' })).toBeTruthy()
    expect(rendered.queryByRole('button', { name: 'Pop out' })).toBeNull()

    fireEvent.click(rendered.getByRole('button', { name: 'Open in browser' }))

    expect(onOpenExternal).toHaveBeenCalledOnce()
  })

  it('prefers pop-out over open-in-browser when both handlers are provided', () => {
    const rendered = render(<PreviewBrowserBar {...baseProps} onOpenExternal={vi.fn()} />)

    expect(rendered.getByRole('button', { name: 'Pop out' })).toBeTruthy()
    expect(rendered.queryByRole('button', { name: 'Open in browser' })).toBeNull()
  })

  it('shows Pop in when the window is already popped out', () => {
    const onPopIn = vi.fn()
    const rendered = render(<PreviewBrowserBar {...baseProps} onPopIn={onPopIn} onPopOut={undefined} />)

    expect(rendered.getByRole('button', { name: 'Pop in' })).toBeTruthy()
    expect(rendered.queryByRole('button', { name: 'Pop out' })).toBeNull()
    expect(rendered.queryByRole('button', { name: 'Open in browser' })).toBeNull()

    fireEvent.click(rendered.getByRole('button', { name: 'Pop in' }))

    expect(onPopIn).toHaveBeenCalledOnce()
  })

  it('keeps the typed text and focus when Enter does not hold an address', () => {
    const input = address(render(<PreviewBrowserBar {...baseProps} />))

    act(() => input.focus())
    fireEvent.change(input, { target: { value: 'http://' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(baseProps.onNavigate).not.toHaveBeenCalled()
    expect(input.value).toBe('http://')
    expect(document.activeElement).toBe(input)
  })
})
