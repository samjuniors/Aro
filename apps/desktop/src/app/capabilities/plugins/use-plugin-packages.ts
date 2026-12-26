import { useStore } from '@nanostores/react'
import { useEffect, useMemo } from 'react'

import { useGatewayRequest } from '@/app/gateway/hooks/use-gateway-request'
import { $pluginRecords } from '@/contrib/plugins-store'
import type { ProfileScope } from '@/hermes'
import { $agentPlugins, $agentPluginsStatus, isDesktopRelevantPlugin, loadAgentPlugins } from '@/store/agent-plugins'

import { mergePluginPackages } from './plugin-packages'

/** Derive the bare profile name a `plugins.manage` call should target. */
export function profileParam(scope: ProfileScope): null | string {
  if (!scope) {
    return null
  }

  return typeof scope === 'string' ? scope : (scope.profile ?? null)
}

/** One row per plugin package for the scoped profile, both halves joined. */
export function usePluginPackages(profile: ProfileScope) {
  const { requestGateway } = useGatewayRequest()
  const desktopRecords = useStore($pluginRecords)
  const agentRows = useStore($agentPlugins)
  const status = useStore($agentPluginsStatus)
  const scope = profileParam(profile)

  useEffect(() => {
    void loadAgentPlugins(requestGateway, scope)
  }, [requestGateway, scope])

  const packages = useMemo(() => {
    // Unread agent rows are unknown, not absent: never offer to install a half that may be there.
    const merged = mergePluginPackages(
      Object.values(desktopRecords),
      status === 'error' ? [] : agentRows.filter(isDesktopRelevantPlugin)
    )

    return status === 'ready' ? merged : merged.map(pkg => ({ ...pkg, agentMissingInProfile: false }))
  }, [agentRows, desktopRecords, status])

  return { packages, requestGateway, scope, status }
}
