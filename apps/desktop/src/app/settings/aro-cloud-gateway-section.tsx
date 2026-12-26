import { useStore } from '@nanostores/react'
import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { AlertCircle, Check, Cloud, Loader2, LogIn, Power, RefreshCw } from '@/lib/icons'
import { $settingsScopeProfile } from '@/store/settings-scope'

import { ListRow, Pill, SettingsSection } from './primitives'

export interface AroCloudGatewaySectionProps {
  gatewayUrl?: string
}

export function AroCloudGatewaySection({ gatewayUrl }: AroCloudGatewaySectionProps) {
  const { t } = useI18n()
  // The worker asks main for the token of ITS profile, so sign-in, session and usage must use the
  // profile these settings edit; the IPC default ('default') would leave a named profile signed out.
  const profileKey = useStore($settingsScopeProfile)

  const [account, setAccount] = useState<{
    uid: string
    email: string
    displayName: string
    photoUrl?: string
    profileKey: string
    expiresAt: number
  } | null>(null)

  const [loading, setLoading] = useState(true)
  const [loggingIn, setLoggingIn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [gatewayStatus, setGatewayStatus] = useState<string | null>(null)

  const [usage, setUsage] = useState<{
    day_utc: string
    requests: { used: number; limit: number }
    ai: { used: number; limit: number }
  } | null>(null)

  const [displayUrl, setDisplayUrl] = useState<string | null>(gatewayUrl || null)

  const aroAuth = typeof window !== 'undefined' ? window.aroDesktop?.aroAuth : undefined
  const aroGateway = typeof window !== 'undefined' ? window.aroDesktop?.aroGateway : undefined

  const refreshState = useCallback(async () => {
    if (!aroAuth) {
      setLoading(false)

      return
    }

    try {
      setLoading(true)
      setError(null)
      const sessionRes = await aroAuth.getSession(profileKey)

      if (sessionRes.ok && sessionRes.account) {
        setAccount(sessionRes.account)

        // Resolve effective OLYQA Cloud Gateway URL from main process if not passed via prop
        let effectiveUrl = gatewayUrl

        if (!effectiveUrl && aroGateway?.getConfig) {
          try {
            const configRes = await aroGateway.getConfig()

            if (configRes.ok && configRes.trustedGatewayUrl) {
              effectiveUrl = configRes.trustedGatewayUrl
            }
          } catch {
            // fallback
          }
        }

        if (effectiveUrl) {
          setDisplayUrl(effectiveUrl)
        }

        // Query gateway readiness and usage quota through OLYQA Gateway IPC
        if (aroGateway) {
          try {
            const readyRes = await aroGateway.ready(effectiveUrl)
            setGatewayStatus(readyRes.ok ? 'ready' : readyRes.status || 'offline')

            const usageRes = await aroGateway.usage(effectiveUrl, profileKey)

            if (usageRes.ok && usageRes.usage) {
              setUsage(usageRes.usage)
            }
          } catch {
            setGatewayStatus('unreachable')
          }
        }
      } else {
        setAccount(null)
        setUsage(null)
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load OLYQA account state')
    } finally {
      setLoading(false)
    }
  }, [aroAuth, aroGateway, gatewayUrl, profileKey])

  useEffect(() => {
    void refreshState()
  }, [refreshState])

  const handleLogin = async () => {
    if (!aroAuth) {return}

    try {
      setLoggingIn(true)
      setError(null)
      const res = await aroAuth.login(undefined, profileKey)

      if (res.ok && res.account) {
        setAccount(res.account)
        void refreshState()
      } else {
        setError(res.error || 'Authentication was cancelled or failed')
      }
    } catch (err: any) {
      setError(err?.message || 'Login failed')
    } finally {
      setLoggingIn(false)
    }
  }

  const handleLogout = async () => {
    if (!aroAuth) {return}

    try {
      setLoading(true)
      setError(null)
      const res = await aroAuth.logout(profileKey)

      if (res.ok) {
        setAccount(null)
        setUsage(null)
        setGatewayStatus(null)
      } else {
        setError(res.error || 'Failed to sign out')
      }
    } catch (err: any) {
      setError(err?.message || 'Sign out failed')
    } finally {
      setLoading(false)
    }
  }

  if (!aroAuth) {
    return null
  }

  return (
    <SettingsSection
      aside={
        <div className="flex items-center gap-2">
          {account ? (
            <Pill tone="primary">
              <Check className="size-3" />
              {t.settings.gateway.cloudConnectedPill}
            </Pill>
          ) : (
            <Pill tone="muted">{t.settings.gateway.cloudSignedOutTitle}</Pill>
          )}
        </div>
      }
      icon={Cloud}
      meta="Firebase & Cloudflare"
      title={t.settings.gateway.cloudTitle}
    >
      {error && (
        <div className="mb-3 flex items-start gap-2 rounded-overlay border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div className="flex-1">
            <span className="font-medium">{t.settings.gateway.authTitle}:</span> {error}
          </div>
          <button
            className="text-xs font-semibold underline hover:no-underline"
            onClick={() => setError(null)}
            type="button"
          >
            Dismiss
          </button>
        </div>
      )}

      {account ? (
        <>
          <ListRow
            action={
              <Button
                disabled={loading}
                onClick={() => void handleLogout()}
                size="sm"
                variant="outline"
              >
                <Power className="size-3.5 text-muted-foreground" />
                {t.settings.gateway.signOut}
              </Button>
            }
            description={`Account: ${account.email} • Profile: ${account.profileKey}`}
            title={account.displayName || 'OLYQA User'}
          />

          {(displayUrl || gatewayStatus) && (
            <ListRow
              action={
                <div className="flex items-center gap-2">
                  <Pill tone={gatewayStatus === 'ready' ? 'primary' : 'muted'}>
                    {gatewayStatus === 'ready' ? t.settings.gateway.cloudConnectedTitle : gatewayStatus || t.settings.gateway.cloudConnecting}
                  </Pill>
                  <Button
                    disabled={loading}
                    onClick={() => void refreshState()}
                    size="icon"
                    variant="ghost"
                  >
                    <RefreshCw className="size-3.5" />
                  </Button>
                </div>
              }
              description={displayUrl || 'Configured via main process'}
              title={t.settings.gateway.cloudTitle}
            />
          )}

          {usage && (
            <ListRow
              action={
                <Pill tone="muted">
                  {usage.requests.used} / {usage.requests.limit} requests today
                </Pill>
              }
              description={`AI BYOK calls: ${usage.ai.used} / ${usage.ai.limit}`}
              title={t.settings.gateway.cloudUsageQuotaTitle}
            />
          )}
        </>
      ) : (
        <ListRow
          action={
            <Button
              disabled={loggingIn || loading}
              onClick={() => void handleLogin()}
              size="sm"
            >
              {loggingIn ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Authenticating...
                </>
              ) : (
                <>
                  <LogIn className="size-3.5" />
                  {t.settings.gateway.signInWith('Google')}
                </>
              )}
            </Button>
          }
          description={t.settings.gateway.cloudDesc}
          title={t.settings.gateway.signInWith('Google')}
        />
      )}
    </SettingsSection>
  )
}
