import { openExternalLink } from '@/lib/external-link'

const CONNECTORS_PATH = '/connectors'

const adminUrl = (base: string): string | null => {
  const origin = base.replace(/\/+$/, '')

  return origin ? `${origin}${CONNECTORS_PATH}` : null
}

/**
 * Open the external connectors administration page ONLY when a portal origin
 * is explicitly configured by the active cloud/provider status.
 *
 * OLYQA does not silently redirect BYOK or local users to Nous Portal when no
 * external portal is configured.
 */
export async function openConnectorsAdmin(): Promise<boolean> {
  try {
    const status = await window.hermesDesktop?.cloud?.status()

    if (!status?.portalBaseUrl) {
      return false
    }

    const url = adminUrl(status.portalBaseUrl)

    if (!url) {
      return false
    }

    openExternalLink(url)

    return true
  } catch {
    return false
  }
}
