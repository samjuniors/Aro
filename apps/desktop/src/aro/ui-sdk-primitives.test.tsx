import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { SessionPicker } from './live'
import {
  Bar,
  Checkbox,
  ConfirmDialog,
  Divider,
  Menu,
  MenuItem,
  MenuSep,
  Modal,
  Segmented,
  Select,
  Tabs,
  Toggle,
} from './ui'

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}

let approveConfirm = false

const agent = createAgent({
  allow: step => !step.confirm || approveConfirm,
})

beforeAll(() => {
  globalThis.__UI_SDK_STRICT__ = true

  Element.prototype.checkVisibility = () => true
  Element.prototype.getClientRects = () => [] as unknown as DOMRectList
  window.document.elementFromPoint = () => null
  window.document.elementsFromPoint = () => []
})

afterEach(() => {
  cleanup()
  approveConfirm = false
})

function WorkspaceControlsHarness() {
  const [liveSync, setLiveSync] = useState(false)
  const [viewMode, setViewMode] = useState<'board' | 'list' | 'timeline'>('board')
  const [activeTab, setActiveTab] = useState<'overview' | 'changes' | 'logs'>('overview')
  const [model, setModel] = useState('opus-4.6')
  const [includeHistory, setIncludeHistory] = useState(false)

  return (
    <div>
      <Toggle aria-label="Live sync" checked={liveSync} onChange={setLiveSync} />
      <Segmented
        aria-label="View mode"
        items={[
          { value: 'board', label: 'Board' },
          { value: 'list', label: 'List' },
          { value: 'timeline', label: 'Timeline' },
        ]}
        onChange={setViewMode}
        value={viewMode}
      />
      <Tabs
        aria-label="Workspace sections"
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'changes', label: 'Changes', count: 3 },
          { value: 'logs', label: 'Logs' },
        ]}
        onChange={setActiveTab}
        value={activeTab}
      />
      <Select
        aria-label="Default model"
        onChange={setModel}
        options={[
          { value: 'opus-4.6', label: 'Opus 4.6', hint: '200k' },
          { value: 'sonnet-4.6', label: 'Sonnet 4.6', hint: '200k' },
          { value: 'haiku-4.6', label: 'Haiku 4.6', hint: '200k' },
        ]}
        value={model}
      />
      <Checkbox
        checked={includeHistory}
        label="Include commit history"
        onChange={setIncludeHistory}
      />
      <Bar aria-label="Context usage" value={64} />
      <output data-testid="state">
        {`${liveSync ? 'on' : 'off'}|${viewMode}|${activeTab}|${model}|${includeHistory ? 'yes' : 'no'}`}
      </output>
    </div>
  )
}

describe('OLYQA @ui-sdk/react primitives', () => {
  it('toggles Switch with pointer activation and blocks disabled changes', async () => {
    function SwitchHarness() {
      const [enabled, setEnabled] = useState(false)

      return (
        <>
          <Toggle aria-label="Telemetry opt-in" checked={enabled} onChange={setEnabled} />
          <Toggle aria-label="Locked policy" checked={true} disabled onChange={() => setEnabled(false)} />
        </>
      )
    }

    render(<SwitchHarness />)

    const switchEl = screen.getByRole('switch', { name: 'Telemetry opt-in' })
    expect(switchEl.getAttribute('aria-checked')).toBe('false')
    expect(switchEl.hasAttribute('data-checked')).toBe(false)

    fireEvent.click(switchEl)
    expect(switchEl.getAttribute('aria-checked')).toBe('true')
    expect(switchEl.hasAttribute('data-checked')).toBe(true)

    switchEl.focus()
    expect(window.document.activeElement).toBe(switchEl)
    fireEvent.click(switchEl)
    expect(switchEl.getAttribute('aria-checked')).toBe('false')

    const disabledEl = screen.getByRole('switch', { name: 'Locked policy' })
    expect(disabledEl.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(disabledEl)
    expect(disabledEl.getAttribute('aria-checked')).toBe('true')
  })

  it('navigates Segmented options with arrow keys, roving tabindex, and non-deselectable choice', () => {
    render(<WorkspaceControlsHarness />)

    const board = screen.getByRole('button', { name: 'Board' })
    const list = screen.getByRole('button', { name: 'List' })
    const timeline = screen.getByRole('button', { name: 'Timeline' })

    expect(board.getAttribute('aria-pressed')).toBe('true')
    expect(board.getAttribute('tabindex')).toBe('0')
    expect(list.getAttribute('tabindex')).toBe('-1')
    expect(timeline.getAttribute('tabindex')).toBe('-1')

    board.focus()
    fireEvent.keyDown(board, { key: 'ArrowRight' })
    expect(window.document.activeElement).toBe(list)

    fireEvent.click(list)
    expect(list.getAttribute('aria-pressed')).toBe('true')
    expect(board.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(list)
    expect(list.getAttribute('aria-pressed')).toBe('true')
  })

  it('navigates Tabs with Left/Right/Home/End keys and roving tabindex', () => {
    render(<WorkspaceControlsHarness />)

    const overview = screen.getByRole('tab', { name: 'Overview' })
    const changes = screen.getByRole('tab', { name: /Changes/ })
    const logs = screen.getByRole('tab', { name: 'Logs' })

    expect(overview.getAttribute('aria-selected')).toBe('true')
    expect(overview.getAttribute('tabindex')).toBe('0')
    expect(changes.getAttribute('tabindex')).toBe('-1')

    overview.focus()
    fireEvent.keyDown(overview, { key: 'ArrowRight' })
    expect(window.document.activeElement).toBe(changes)
    expect(changes.getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(changes, { key: 'End' })
    expect(window.document.activeElement).toBe(logs)
    expect(logs.getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(logs, { key: 'Home' })
    expect(window.document.activeElement).toBe(overview)
    expect(overview.getAttribute('aria-selected')).toBe('true')
  })

  it('operates Select via pointer, keyboard navigation, Escape dismissal, and disabled guard', () => {
    function SelectHarness() {
      const [val, setVal] = useState('terminal')

      return (
        <>
          <Select
            aria-label="Agent kind"
            onChange={setVal}
            options={[
              { value: 'terminal', label: 'Terminal', hint: 'CLI' },
              { value: 'ide', label: 'IDE', hint: 'Editor' },
              { value: 'cloud', label: 'Cloud', disabled: true },
            ]}
            value={val}
          />
          <Select
            aria-label="Locked kind"
            disabled
            onChange={setVal}
            options={[{ value: 'terminal', label: 'Terminal' }]}
            value="terminal"
          />
          <output data-testid="select-val">{val}</output>
        </>
      )
    }

    render(<SelectHarness />)

    const trigger = screen.getByRole('combobox', { name: 'Agent kind' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.textContent).toContain('Terminal')

    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    const listbox = screen.getByRole('listbox')
    expect(listbox).toBeTruthy()
    const ideOption = screen.getByRole('option', { name: /IDE/ })
    fireEvent.click(ideOption)

    expect(screen.getByTestId('select-val').textContent).toBe('ide')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.textContent).toContain('IDE')

    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByTestId('select-val').textContent).toBe('ide')

    const locked = screen.getByRole('combobox', { name: 'Locked kind' })
    expect(locked.hasAttribute('disabled')).toBe(true)
    fireEvent.click(locked)
    expect(locked.getAttribute('aria-expanded')).toBe('false')
  })

  it('wires Modal dialog role, title/description, close button, and Escape dismissal', () => {
    const onClose = vi.fn()
    render(
      <Modal onClose={onClose} open={true} sub="Changes apply to this workspace" title="Workspace settings">
        <p>Body copy</p>
      </Modal>
    )

    const dialog = screen.getByRole('dialog', { name: 'Workspace settings' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
    expect(screen.getByText('Changes apply to this workspace')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('wires ConfirmDialog as alertdialog with distinct Cancel and Confirm paths', () => {
    const onConfirm = vi.fn()
    const onClose = vi.fn()

    const { rerender } = render(
      <ConfirmDialog
        cancelLabel="Keep"
        confirmLabel="Delete forever"
        confirmPrompt="Permanently deletes this workspace"
        danger
        description="This action cannot be undone."
        onClose={onClose}
        onConfirm={onConfirm}
        open={true}
        title="Delete workspace?"
      />
    )

    const dialog = screen.getByRole('alertdialog', { name: 'Delete workspace?' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(screen.getByText('This action cannot be undone.')).toBeTruthy()

    const cancelBtn = screen.getByRole('button', { name: 'Keep' })
    const confirmBtn = screen.getByRole('button', { name: 'Delete forever' })
    expect(cancelBtn.hasAttribute('data-agent-confirm')).toBe(false)
    expect(confirmBtn.getAttribute('data-agent-confirm')).toBe('Permanently deletes this workspace')

    fireEvent.click(cancelBtn)
    expect(onConfirm).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)

    rerender(
      <ConfirmDialog
        cancelLabel="Keep"
        confirmLabel="Delete forever"
        danger
        description="This action cannot be undone."
        onClose={onClose}
        onConfirm={onConfirm}
        open={true}
        title="Delete workspace?"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Delete forever' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('toggles Checkbox via pointer and its label and respects disabled state', () => {
    function CheckboxHarness() {
      const [checked, setChecked] = useState(false)

      return (
        <>
          <Checkbox checked={checked} label="Stage all hunks" onChange={setChecked} />
          <Checkbox checked={false} disabled label="Read-only lock" onChange={setChecked} />
        </>
      )
    }

    render(<CheckboxHarness />)

    const cb = screen.getByRole('checkbox', { name: 'Stage all hunks' })
    expect(cb.getAttribute('aria-checked')).toBe('false')
    expect(cb.hasAttribute('data-checked')).toBe(false)

    fireEvent.click(cb)
    expect(cb.getAttribute('aria-checked')).toBe('true')
    expect(cb.hasAttribute('data-checked')).toBe(true)

    cb.focus()
    expect(window.document.activeElement).toBe(cb)
    fireEvent.click(screen.getByText('Stage all hunks'))
    expect(cb.getAttribute('aria-checked')).toBe('false')

    const disabledCb = screen.getByRole('checkbox', { name: 'Read-only lock' })
    expect(disabledCb.getAttribute('aria-disabled') ?? disabledCb.getAttribute('disabled')).not.toBeNull()
    fireEvent.click(disabledCb)
    expect(disabledCb.getAttribute('aria-checked')).toBe('false')
  })

  it('renders Bar as progressbar (determinate and indeterminate) and Divider as separator', () => {
    render(
      <div>
        <Bar aria-label="Build progress" value={72} />
        <Bar aria-label="Syncing" indeterminate />
        <Divider />
        <Divider orientation="vertical" />
        <Divider decorative />
      </div>
    )

    const det = screen.getByRole('progressbar', { name: 'Build progress' })
    expect(det.getAttribute('aria-valuenow')).toBe('72')

    const indet = screen.getByRole('progressbar', { name: 'Syncing' })
    expect(indet.getAttribute('aria-valuenow')).toBeNull()
    expect(indet.hasAttribute('data-indeterminate')).toBe(true)

    const separators = screen.getAllByRole('separator')
    expect(separators).toHaveLength(2)
    expect(separators[1].getAttribute('aria-orientation')).toBe('vertical')
  })

  it('opens Menu, runs MenuItem onSelect, marks destructive items, and closes on Escape', () => {
    const onRename = vi.fn()
    const onDelete = vi.fn()

    render(
      <Menu
        trigger={open => (
          <button aria-label="Session actions" data-test-open={open ? 'yes' : 'no'} type="button">
            Actions
          </button>
        )}
      >
        {() => (
          <>
            <MenuItem label="Rename" onClick={onRename} />
            <MenuSep />
            <MenuItem danger label="Delete" onClick={onDelete} />
          </>
        )}
      </Menu>
    )

    const trigger = screen.getByRole('button', { name: 'Session actions' })
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('menu')).toBeTruthy()
    expect(screen.getByRole('separator')).toBeTruthy()

    const deleteItem = screen.getByRole('menuitem', { name: 'Delete' })
    expect(deleteItem.hasAttribute('data-destructive')).toBe(true)

    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    expect(onRename).toHaveBeenCalledTimes(1)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('opens SessionPicker popover, filters sessions, and dismisses on Escape', () => {
    const sampleSessions = [
      {
        id: 'sess-alpha',
        title: 'Alpha migration',
        started_at: Date.now() - 60_000,
        last_active: Date.now(),
        ended_at: null,
        is_active: true,
        message_count: 3,
        tool_call_count: 1,
        input_tokens: 100,
        output_tokens: 200,
        model: 'opus-4.6',
        preview: null,
        source: null,
      },
      {
        id: 'sess-beta',
        title: 'Beta release notes',
        started_at: Date.now() - 120_000,
        last_active: Date.now() - 30_000,
        ended_at: null,
        is_active: false,
        message_count: 1,
        tool_call_count: 0,
        input_tokens: 50,
        output_tokens: 50,
        model: 'sonnet-4.6',
        preview: null,
        source: null,
      },
    ]

    render(<SessionPicker activeStoredId="sess-alpha" sessions={sampleSessions} />)

    const trigger = screen.getByRole('button', { name: 'Switch session' })
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Switch session' })
    expect(dialog).toBeTruthy()

    const search = screen.getByRole('textbox', { name: 'Search sessions' })
    fireEvent.change(search, { target: { value: 'beta' } })
    expect(screen.getByText('Beta release notes')).toBeTruthy()
    expect(screen.queryByText('Alpha migration')).toBeNull()

    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Switch session' })).toBeNull()
  })

  it('exposes all named controls to @ui-sdk/react/agent and executes agent.act steps', async () => {
    render(<WorkspaceControlsHarness />)

    const components = agent
      .snapshot()
      .filter(entry => !entry.offPage && entry.component !== 'more')

    for (const entry of components) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }

    const labels = components.map(entry => entry.label)

    for (const label of [
      'Live sync',
      'View mode',
      'Workspace sections',
      'Default model',
      'Include commit history',
      'Context usage',
    ]) {
      expect(labels, `${label} is missing from agent snapshot`).toContain(label)
    }

    const modelEntry = components.find(entry => entry.label === 'Default model')
    expect(modelEntry?.actions).toContain('setValue')

    const result = await act(async () =>
      agent.act({
        steps: [
          { ref: 'Live sync', action: 'toggle' },
          { ref: 'List', action: 'toggle' },
          { ref: 'Workspace sections', action: 'setValue', args: ['Logs'] },
          { ref: 'Default model', action: 'setValue', args: ['Sonnet 4.6'] },
          { ref: 'Include commit history', action: 'toggle' },
        ],
      })
    )

    expect(result.ok, result.error?.message).toBe(true)
    expect(screen.getByTestId('state').textContent).toBe('on|list|logs|sonnet-4.6|yes')
  })

  it('gates destructive ConfirmDialog confirmation via data-agent-confirm in @ui-sdk/react/agent', async () => {
    const onConfirm = vi.fn()

    function DestructiveHarness() {
      const [open, setOpen] = useState(true)

      return (
        <ConfirmDialog
          cancelLabel="Keep project"
          confirmLabel="Erase project"
          confirmPrompt="Permanently erases project files"
          danger
          description="Removes every tracked file."
          onClose={() => setOpen(false)}
          onConfirm={onConfirm}
          open={open}
          title="Erase workspace?"
        />
      )
    }

    render(<DestructiveHarness />)

    const refused = await act(async () =>
      agent.act({
        steps: [{ ref: 'Erase workspace?', action: 'press', args: ['Erase project'] }],
      })
    )

    expect(refused.ok).toBe(false)
    expect(onConfirm).not.toHaveBeenCalled()

    approveConfirm = true

    const allowed = await act(async () =>
      agent.act({
        steps: [{ ref: 'Erase workspace?', action: 'press', args: ['Erase project'] }],
      })
    )

    expect(allowed.ok, allowed.error?.message).toBe(true)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
