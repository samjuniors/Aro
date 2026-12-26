import { useStore } from '@nanostores/react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import type { HermesGateway, ProfileScope } from '@/hermes'
import { useI18n } from '@/i18n'
import { $freeTierStatus } from '@/store/free-tier'
import { openFreeTierSignIn } from '@/store/free-tier-sign-in'

import { ConnectorsDirectory } from './connectors-directory'
import { prefetchConnectorTools } from './data/prefetch'
import { EMPTY_CONNECTORS_FILTER } from './derive'
import { GithubCard } from './github-card'
import type { ConnectorsFilter, HostedPhase } from './types'
import { useConnectors } from './use-connectors'

export interface ConnectorsTabProps {
  gateway: HermesGateway | null
  /** Leave out connectors that have not been added (the Plugins page lists those itself). */
  installedOnly?: boolean
  profile: ProfileScope
}

export function ConnectorsTab({ gateway, installedOnly = false, profile }: ConnectorsTabProps) {
  const { t } = useI18n()
  const freeTier = useStore($freeTierStatus)
  const [filter, setFilter] = useState<ConnectorsFilter>(EMPTY_CONNECTORS_FILTER)
  const connectors = useConnectors({ gateway, profile })
  const { hosted } = connectors

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 px-4 pb-2">
      <ConnectorsDirectory
        addYourOwn={
          // The Plugins page has its own.
          installedOnly ? null : (
            <Button disabled={connectors.addDisabled} onClick={connectors.add} size="xs" variant="outline">
              {t.connectorsPage.add.action}
            </Button>
          )
        }
        busyKey={connectors.busyKey}
        cards={installedOnly ? connectors.cards.filter(card => card.state !== 'available') : connectors.cards}
        filter={filter}
        hostedFailed={hosted.phase === 'failed'}
        loading={connectors.loading}
        notices={
          <>
            <GithubCard />
            <HostedNotice hasGuest={freeTier?.has_guest === true} phase={hosted.phase} />
          </>
        }
        onFilterChange={setFilter}
        onOpen={connectors.open}
        onPrefetch={card => {
          if (card.ways.hosted) {
            prefetchConnectorTools(profile, card.slug)
          }
        }}
        onRetryHosted={hosted.refetch}
        onServerToggle={connectors.toggleServer}
        onVerb={connectors.runVerb}
        selectedKey={connectors.openKey}
      />
      {connectors.dialogs}
    </div>
  )
}

function HostedNotice({ hasGuest, phase }: { hasGuest: boolean; phase: HostedPhase }) {
  const { t } = useI18n()
  const copy = t.connectorsPage.page

  if (phase === 'signedOut') {
    return (
      <p className="flex shrink-0 items-center gap-1 text-aro-2xs text-(--ui-text-tertiary)">
        {copy.signInLine}
        <Button onClick={() => openFreeTierSignIn()} size="xs" variant="text">
          {copy.signIn}
        </Button>
      </p>
    )
  }

  return hasGuest ? <p className="shrink-0 text-aro-2xs text-(--ui-text-tertiary)">{copy.freeTierNote}</p> : null
}
