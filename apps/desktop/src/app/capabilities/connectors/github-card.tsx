import { useStore } from '@nanostores/react'
import { useEffect } from 'react'

import { $githubAccount, $githubConnecting, connectGithub, refreshGithubAccount } from '@/aro/github-connect'
import { Button } from '@/components/ui/button'
import { ConnectorLogo } from '@/components/ui/connector-logo'
import { useI18n } from '@/i18n'
import { isDesktopFsRemoteMode } from '@/lib/desktop-fs'

/** GitHub is not an MCP server here: the agent and the repository picker use the `gh` sign-in on this computer. */
export function GithubCard() {
  const { t } = useI18n()
  const copy = t.aroGithub
  const account = useStore($githubAccount)
  const connecting = useStore($githubConnecting)
  // Tasks on another machine use that machine's sign-in, which this card cannot see.
  const available = Boolean(window.hermesDesktop?.githubAccount) && !isDesktopFsRemoteMode()

  useEffect(() => {
    if (available) {
      // Offline: the card keeps offering Connect, which then says what failed.
      void refreshGithubAccount().catch(() => undefined)
    }
  }, [available])

  if (!available) {
    return null
  }

  return (
    <div
      className="flex shrink-0 items-center gap-3 rounded-panel border border-(--ui-stroke-quaternary) bg-(--ui-bg-elevated) p-3"
      data-connector="github"
    >
      <ConnectorLogo className="size-9 shrink-0 rounded-control" connector={{ name: 'github', title: 'GitHub' }} />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-xs font-semibold text-(--ui-text-primary)">{copy.name}</span>
        <p className="text-xs leading-snug text-(--ui-text-secondary)">
          {account?.login ? copy.connected(account.login) : copy.description}
        </p>
      </div>
      {account?.login ? (
        <Button
          onClick={() => void window.hermesDesktop?.openExternal?.('https://github.com/settings/applications')}
          size="xs"
          variant="secondary"
        >
          {t.aroComposer.whereGithubAccess}
        </Button>
      ) : (
        <Button disabled={connecting} loading={connecting} onClick={() => void connectGithub()} size="xs" variant="outline">
          {t.aroComposer.whereConnectGithub}
        </Button>
      )}
    </div>
  )
}
