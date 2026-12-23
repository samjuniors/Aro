import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { connectorsListQueryKey } from '@/app/capabilities/connectors/data/keys'
import { listConnectors } from '@/app/capabilities/connectors/data/rpc'
import { CAPABILITIES_ROUTE } from '@/app/routes'
import { Codicon } from '@/components/ui/codicon'
import { ConnectorLogo } from '@/components/ui/connector-logo'
import { listMcpServers } from '@/hermes'
import { useI18n } from '@/i18n'
import { connectorIconUrl, connectorTitle } from '@/lib/connector-tools'
import { queryClient } from '@/lib/query-client'
import { $activeGatewayProfile } from '@/store/profile'

const SHOWN = 3
const STALE_MS = 5 * 60_000

/** Claude's "Connectors" block: the accounts and MCP servers this profile has switched on, nothing else. */
export function SummaryConnectors() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const profile = useStore($activeGatewayProfile)
  const [expanded, setExpanded] = useState(false)

  // Same key as the Connectors page, so opening one warms the other.
  const hosted = useQuery(
    {
      queryFn: () => listConnectors(profile),
      queryKey: connectorsListQueryKey(profile),
      retry: false,
      staleTime: STALE_MS
    },
    queryClient
  )

  const local = useQuery(
    {
      enabled: Boolean(window.hermesDesktop?.api),
      queryFn: () => listMcpServers(),
      queryKey: ['summary-mcp-servers', profile],
      retry: false,
      staleTime: STALE_MS
    },
    queryClient
  )

  const rows = [
    ...(hosted.data?.connectors ?? [])
      .filter(row => row.connected && row.enabled)
      .map(row => ({
        iconUrl: connectorIconUrl(row.connector),
        key: `hosted:${row.connector}`,
        name: row.connector,
        title: connectorTitle(row.connector)
      })),
    ...(local.data?.servers ?? [])
      .filter(server => server.enabled)
      .map(server => ({
        iconUrl: undefined,
        key: `local:${server.name}`,
        name: server.name,
        title: connectorTitle(server.name)
      }))
  ]

  const openConnectors = () => navigate(`${CAPABILITIES_ROUTE}?tab=connectors`)

  return (
    <div className="aro-summary-section aro-summary-connectors" data-aro-summary-connectors="">
      <button className="aro-summary-section-title" onClick={openConnectors} type="button">
        {t.aroSummary.connectors}
      </button>
      {(expanded ? rows : rows.slice(0, SHOWN)).map(row => (
        <button className="aro-summary-row" key={row.key} onClick={openConnectors} type="button">
          <ConnectorLogo className="size-4 shrink-0 rounded-control" connector={row} />
          <span className="aro-summary-label">{row.title}</span>
        </button>
      ))}
      {rows.length > SHOWN && (
        <button
          aria-expanded={expanded}
          className="aro-summary-row aro-summary-muted"
          onClick={() => setExpanded(value => !value)}
          type="button"
        >
          {expanded ? t.aroSidebar.showLess : t.aroSidebar.showMore(rows.length - SHOWN)}
        </button>
      )}
      {rows.length === 0 && (hosted.isFetched || local.isFetched) && (
        <button className="aro-summary-row" onClick={openConnectors} type="button">
          <Codicon name="add" />
          <span className="aro-summary-label">{t.aroSummary.addConnector}</span>
        </button>
      )}
    </div>
  )
}
