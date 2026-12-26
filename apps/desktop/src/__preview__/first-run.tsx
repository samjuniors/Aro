import '../styles.css'

import { createRoot } from 'react-dom/client'

import { DesktopInstallOverlay } from '../components/desktop-install-overlay'
import { Picker } from '../components/onboarding'
import { ProjectStep } from '../components/onboarding/project-step'
import { SetupFrame } from '../components/onboarding/setup-frame'
import { ProfileI18nProvider as I18nProvider } from '../i18n/profile-provider'
import { $desktopOnboarding } from '../store/onboarding'

const q = new URLSearchParams(location.search)
const view = q.get('view') ?? 'welcome'
document.documentElement.dataset.hermesMode = q.get('mode') ?? 'dark'

if (q.get('mode') !== 'light') {
  document.documentElement.classList.add('dark')
}

const stages = [
  'prerequisites',
  'repository',
  'venv',
  'python-deps',
  'config',
  'products',
  'setup',
  'gateway',
  'complete'
].map(name => ({ name, title: name, category: 'runtime', needs_user_input: false }))
const done = (n: number) => Object.fromEntries(stages.slice(0, n).map(s => [s.name, { state: 'succeeded' }]))
const log = Array.from({ length: 14 }, (_, i) => ({ ts: 0, stage: 'repository', line: `-> step output line ${i + 1}` }))

const state: any = {
  active: false,
  manifest: null,
  stages: {},
  error: null,
  log: [],
  startedAt: null,
  completedAt: null,
  setupChoice: null,
  unsupportedPlatform: null,
  bundled: false
}

if (view === 'welcome') {
  state.setupChoice = { platform: 'win32', activeRoot: 'C:/x', local: 'none', bundled: false }
}

if (view === 'install') {
  Object.assign(state, {
    active: true,
    manifest: { type: 'manifest', stages, protocolVersion: 1 },
    stages: { ...done(3), 'python-deps': { state: 'running', startedAt: Date.now() } },
    log
  })
}

if (view === 'failed') {
  Object.assign(state, {
    active: false,
    manifest: { type: 'manifest', stages, protocolVersion: 1 },
    stages: { ...done(1), repository: { state: 'failed' } },
    log,
    error:
      "OLYQA couldn't download its files. Check your internet connection, then try again.\nDetails: git clone failed; no checkout published"
  })
}

;(window as any).hermesDesktop = {
  getBootstrapState: async () => state,
  onBootstrapEvent: () => () => {},
  continueBootstrapLocal: async () => ({ ok: true }),
  getRecentLogs: async () => ({ lines: [] }),
  platform: 'win32'
}

$desktopOnboarding.set({
  ...$desktopOnboarding.get(),
  providers: [
    { id: 'anthropic', name: 'Claude', flow: 'pkce', cli_command: '', docs_url: '', status: { logged_in: false } },
    {
      id: 'openai-codex',
      name: 'ChatGPT',
      flow: 'device_code',
      cli_command: '',
      docs_url: '',
      status: { logged_in: false }
    }
  ] as any
})

const body =
  view === 'signin' ? (
    <div className="aro-setup-surface">
      <SetupFrame resizeWindow={false} stage="provider" title="">
        <Picker ctx={{} as any} />
      </SetupFrame>
    </div>
  ) : view === 'project' ? (
    <div className="aro-setup-surface">
      <SetupFrame resizeWindow={false} stage="workspace" title="">
        <ProjectStep onDone={() => {}} />
      </SetupFrame>
    </div>
  ) : (
    <DesktopInstallOverlay />
  )

createRoot(document.getElementById('root')!).render(<I18nProvider>{body}</I18nProvider>)
