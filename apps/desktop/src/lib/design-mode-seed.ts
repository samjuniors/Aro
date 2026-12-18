import type { ChatMessage } from '@/lib/chat-messages'
import { $desktopBoot } from '@/store/boot'
import { $desktopOnboarding } from '@/store/onboarding'
import { setApprovalRequest } from '@/store/prompts'
import { $activeSessionId, $gatewayState, $messages, $selectedStoredSessionId, $sessions } from '@/store/session'
import type { SessionInfo } from '@/types/hermes'

const SESSION_ID = 'design-session'
const now = Math.floor(Date.now() / 1000)

const text = (id: string, role: ChatMessage['role'], body: string): ChatMessage => ({
  id,
  role,
  parts: [{ type: 'text', text: body }]
})

const tool = (id: string, toolName: string, args: Record<string, unknown>, result: unknown) =>
  ({
    type: 'tool-call',
    toolCallId: id,
    toolName,
    args,
    argsText: JSON.stringify(args),
    result,
    timestamp: now,
    completedAt: now
  }) as never

/**
 * Design mode only (`?seed=1` on the port-3000 browser build): one fake session
 * with a short transcript and, with `&approval=1`, a pending approval, so layout
 * work (header, summary card, approval row) can be looked at without a backend.
 * Fixtures are inline here and never imported by product code.
 */
export function seedDesignModeSession(withApproval: boolean): string {
  const session: SessionInfo = {
    ended_at: null,
    id: SESSION_ID,
    input_tokens: 1200,
    is_active: true,
    last_active: now,
    message_count: 4,
    model: 'design-model',
    output_tokens: 800,
    preview: 'Refactor the settings page',
    source: 'desktop',
    started_at: now - 600,
    title: 'Refactor the settings page',
    tool_call_count: 2
  }

  $sessions.set([session])
  $selectedStoredSessionId.set(SESSION_ID)
  $activeSessionId.set(SESSION_ID)

  $messages.set([
    text('u1', 'user', 'Can you split the settings page into smaller components?'),
    {
      id: 'a1',
      role: 'assistant',
      parts: [
        {
          type: 'text',
          text: 'Yes. I will extract the appearance and billing sections first, then wire them back in.'
        },
        tool('t1', 'read_file', { path: 'src/app/settings/index.tsx' }, { content: '…' }),
        tool('t2', 'search_files', { pattern: 'SettingsSection', path: 'src/app/settings' }, { matches: 6 }),
        tool('t3', 'patch', { path: 'src/app/settings/appearance.tsx' }, { success: true, diff: '+42 -0' })
      ]
    } as ChatMessage,
    text('u2', 'user', 'Sounds good. Keep the existing tests passing.'),
    {
      id: 'a2',
      role: 'assistant',
      parts: [
        tool('t4', 'terminal', { command: 'npm test -- settings' }, { output: '15 passed, 0 failed', exit_code: 0 }),
        {
          ...(tool(
            't5',
            'write_file',
            { path: 'src/app/settings/billing.tsx' },
            { success: true }
          ) as object),
          toolResultMetadata: {
            inline_diff: '--- a/src/app/settings/billing.tsx\n+++ b/src/app/settings/billing.tsx\n@@ -0,0 +1,3 @@\n+export function Billing() {\n+  return null\n+}',
            diff_stats: { added: 64, removed: 0 }
          }
        } as never,
        {
          type: 'text',
          text: [
            'Done with the first pass. The settings page is now three small components:',
            '',
            '- `appearance.tsx` holds the theme and font controls',
            '- `billing.tsx` holds the plan card and invoices',
            '- `index.tsx` only lays the sections out',
            '',
            'Ran `npm test -- settings`: **15 passed, 0 failed**. One thing to check by hand:',
            '',
            '```tsx',
            'export function SettingsPage() {',
            '  return <Appearance /> // billing moved to its own route',
            '}',
            '```'
          ].join('\n')
        }
      ]
    } as ChatMessage
  ])

  if (withApproval) {
    setApprovalRequest({
      command: 'npm run test -- settings',
      description: 'Run the settings tests',
      sessionId: SESSION_ID
    })
  }

  return `/${SESSION_ID}`
}

/**
 * `?onboarding=1`: open the first-run overlay on the "model connected" screen,
 * whose Continue button leads into the presentation steps (purpose, detail,
 * appearance). No provider is contacted; the model-options query simply fails.
 */
export function seedDesignModeOnboarding(): void {
  // The stub has no connection, so the real boot hook fails shortly after load
  // and parks the app in offline mode, which hides this overlay. Clear that.
  $desktopBoot.set({
    ...$desktopBoot.get(),
    error: null,
    offlineMode: false,
    offlineModeForError: null,
    progress: 100,
    running: false,
    visible: false
  })
  // The overlay only arms itself once the gateway reports open.
  $gatewayState.set('open')
  $desktopOnboarding.set({
    ...$desktopOnboarding.get(),
    configured: false,
    flow: {
      currentModel: 'design-model',
      label: 'Design Provider',
      providerSlug: 'design',
      saving: false,
      status: 'confirming_model'
    },
    manual: false,
    requested: false
  })
}
