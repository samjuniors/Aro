import { beforeEach, describe, expect, it, vi } from 'vitest'

// A failed hub action (non-zero subprocess exit) must REJECT so callers toast
// it — the Aug 2026 report shape was a scan-gated/failed `hermes skills
// install` exiting non-zero with no toast, no list change, and no error
// anywhere in the UI: the user read it as "install did nothing".

const getActionStatus = vi.fn()
const installSkillFromHub = vi.fn()
const cancelSkillHubAction = vi.fn()

vi.mock('@/hermes', () => ({
  getActionStatus: (...args: unknown[]) => getActionStatus(...args),
  cancelSkillHubAction: (...args: unknown[]) => cancelSkillHubAction(...args),
  commitSkillHubMutation: vi.fn(),
  installSkillFromHub: (...args: unknown[]) => installSkillFromHub(...args),
  uninstallSkillFromHub: vi.fn(),
  updateSkillsFromHub: vi.fn()
}))

vi.mock('@/lib/query-client', () => ({
  queryClient: { invalidateQueries: vi.fn() }
}))

vi.mock('@/lib/slash-completion-cache', () => ({
  invalidateSlashCompletions: vi.fn()
}))

vi.mock('@/store/activity', () => ({
  upsertDesktopActionTask: vi.fn()
}))

// hub-actions subscribes to the active gateway profile at module scope (its
// per-profile state wipe); a minimal stub keeps this test off the real store.
vi.mock('@/store/profile', () => ({
  $activeGatewayProfile: { subscribe: vi.fn() },
  normalizeProfileKey: (value: unknown) => String(value ?? '') || 'default'
}))

import { $hubActions, $hubInstalledOverride, HubActionCancelledError, installHubSkill } from './hub-actions'

describe('installHubSkill failure surfacing', () => {
  beforeEach(() => {
    getActionStatus.mockReset()
    installSkillFromHub.mockReset()
    cancelSkillHubAction.mockReset()
    $hubActions.set({})
    $hubInstalledOverride.set({})
  })

  it('rejects with the action log tail when the subprocess exits non-zero', async () => {
    installSkillFromHub.mockResolvedValue({ name: 'skills-install-ascii-art-dd7bccf1' })
    getActionStatus.mockResolvedValue({
      name: 'skills-install-ascii-art-dd7bccf1',
      running: false,
      exit_code: 1,
      pid: 4242,
      lines: ['Resolving ascii-art...', 'Error: security scan blocked install']
    })

    await expect(installHubSkill('ascii-art')).rejects.toThrow('security scan blocked install')

    // A failed install must not paint the row as installed.
    expect($hubInstalledOverride.get()['ascii-art']).toBeUndefined()
    // ...but the row's running flag still settles to false for the button.
    expect($hubActions.get()['ascii-art']?.running).toBe(false)
  })

  it('does not claim success if a backend loses the action exit receipt', async () => {
    installSkillFromHub.mockResolvedValue({ name: 'aro-skills-install-0123456789abcdefabcd' })
    getActionStatus.mockResolvedValue({
      name: 'aro-skills-install-0123456789abcdefabcd',
      running: false,
      exit_code: null,
      pid: null,
      lines: ['Worker restarted']
    })

    await expect(installHubSkill('official/reviewer')).rejects.toThrow(/without a confirmed exit code/)
    expect($hubInstalledOverride.get()['official/reviewer']).toBeUndefined()
    expect($hubActions.get()['official/reviewer']?.running).toBe(false)
  })

  it('rejects with the exit code when the log carries no detail', async () => {
    installSkillFromHub.mockResolvedValue({ name: 'skills-install-x-00000000' })
    getActionStatus.mockResolvedValue({
      name: 'skills-install-x-00000000',
      running: false,
      exit_code: 7,
      pid: 4242,
      lines: []
    })

    await expect(installHubSkill('x')).rejects.toThrow('exited with code 7')
  })

  it('treats canceled queued jobs as neither installed nor successful', async () => {
    installSkillFromHub.mockResolvedValue({ name: 'aro-skills-install-0123456789abcdefabcd' })
    getActionStatus.mockResolvedValue({
      name: 'aro-skills-install-0123456789abcdefabcd',
      running: false,
      exit_code: 130,
      pid: null,
      lines: ['OLYQA: canceled before the installer started.']
    })

    await expect(installHubSkill('official/example')).rejects.toBeInstanceOf(HubActionCancelledError)
    expect($hubInstalledOverride.get()['official/example']).toBeUndefined()
    expect($hubActions.get()['official/example']?.running).toBe(false)
    expect($hubActions.get()['official/example']?.actionName).toBe('aro-skills-install-0123456789abcdefabcd')
  })

  it('resolves and flips the row on a clean exit', async () => {
    installSkillFromHub.mockResolvedValue({ name: 'skills-install-ok-11111111' })
    getActionStatus.mockResolvedValue({
      name: 'skills-install-ok-11111111',
      running: false,
      exit_code: 0,
      pid: 4242,
      lines: ['Installed ok']
    })

    await expect(installHubSkill('ok')).resolves.toBeUndefined()
    expect($hubInstalledOverride.get()['ok']).toBe(true)
  })
})
