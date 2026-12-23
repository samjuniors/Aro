import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { getApiRequestConnection } from '@/hermes'
import { useI18n } from '@/i18n'
import { KeyRound, Loader2, Trash2 } from '@/lib/icons'
import { queryClient } from '@/lib/query-client'
import { confirm } from '@/store/confirm'
import { notify, notifyError } from '@/store/notifications'

const OPENAI_SLOT = 'OPENAI_API_KEY'

export interface WindowsProviderVaultState {
  supported: boolean
  managed: boolean
  configured: boolean
  busy: boolean
  /** True while the vault status for the current slot/profile is still unknown. Until it is
   *  known, callers must not offer a plaintext key field: on Windows it would bypass the vault. */
  checking: boolean
  /** Asks main again: true = save through the vault, false = no vault here, null = unknown. */
  checkSupport: () => Promise<boolean | null>
  promptSet: () => Promise<'saved' | 'cancelled' | 'busy' | 'unavailable' | 'blocked'>
  remove: () => Promise<boolean>
}

export function useWindowsProviderVault({
  varKey,
  profile,
  enabled = true,
  onChanged
}: {
  varKey: string
  profile?: string
  enabled?: boolean
  onChanged?: (configured: boolean) => void
}): WindowsProviderVaultState {
  const [supported, setSupported] = useState(false)
  const [managed, setManaged] = useState(false)
  const [configured, setConfigured] = useState(false)
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)

  const api = typeof window !== 'undefined' ? window.hermesDesktop?.providerKeys : undefined
  const active = Boolean(enabled && varKey === OPENAI_SLOT && api)
  const connectionId = active ? getApiRequestConnection() : null

  useEffect(() => {
    if (!active || !api) {
      setSupported(false)
      setManaged(false)
      setConfigured(false)
      setChecking(false)

      return
    }

    let cancelled = false
    setChecking(true)

    void api
      .status({ connectionId, profile })
      .then(result => {
        if (cancelled) {
          return
        }

        setSupported(result.supported)
        setManaged(result.managed)
        setConfigured(result.configured)
        setChecking(false)
      })
      .catch(() => {
        if (!cancelled) {
          setSupported(false)
          setManaged(false)
          setConfigured(false)
          setChecking(false)
        }
      })

    return () => void (cancelled = true)
  }, [active, api, connectionId, profile])

  const checkSupport = useCallback(async (): Promise<boolean | null> => {
    if (!active || !api) {
      return false
    }

    try {
      const result = await api.status({ connectionId: getApiRequestConnection(), profile })

      setSupported(result.supported)
      setManaged(result.managed)
      setConfigured(result.configured)

      return result.supported
    } catch {
      return null
    }
  }, [active, api, profile])

  const promptSet = useCallback(async () => {
    if (!api) {
      return 'unavailable' as const
    }

    setBusy(true)

    try {
      const result = await api.promptSet({ connectionId: getApiRequestConnection(), profile })

      setManaged(result.managed)
      setConfigured(result.configured)

      if (result.status === 'saved') {
        void queryClient.invalidateQueries({ queryKey: ['model-options'] })
        onChanged?.(result.configured)
        notify({
          kind: 'success',
          title: 'Saved to Windows Vault',
          message: 'OpenAI API key saved in Windows credential protection.'
        })
      } else if (result.status === 'blocked' || result.status === 'unavailable') {
        notifyError(new Error(result.message || 'Windows credential prompt is unavailable.'), 'Could not save OpenAI API key')
      }

      return result.status
    } catch (err) {
      notifyError(err, 'Could not save OpenAI API key')

      return 'unavailable' as const
    } finally {
      setBusy(false)
    }
  }, [api, onChanged, profile])

  const remove = useCallback(async () => {
    if (!api) {
      return false
    }

    if (
      !(await confirm({
        destructive: true,
        title: 'Remove OpenAI API key from Windows Vault for this profile?'
      }))
    ) {
      return false
    }

    setBusy(true)

    try {
      const result = await api.remove({ connectionId: getApiRequestConnection(), profile })

      setManaged(result.managed)
      setConfigured(result.configured)

      if (result.message) {
        notifyError(new Error(result.message), 'Could not remove OpenAI API key')

        return false
      }

      if (result.removed) {
        void queryClient.invalidateQueries({ queryKey: ['model-options'] })
        onChanged?.(result.configured)
        notify({
          kind: 'success',
          title: 'Removed',
          message: 'Removed OpenAI API key from Windows Vault.'
        })
      }

      return result.removed
    } catch (err) {
      notifyError(err, 'Could not remove OpenAI API key')

      return false
    } finally {
      setBusy(false)
    }
  }, [api, onChanged, profile])

  return { supported, managed, configured, busy, checking: active && checking, checkSupport, promptSet, remove }
}

export function WindowsVaultKeyControl({
  vault,
  showRemove = true
}: {
  vault: WindowsProviderVaultState
  showRemove?: boolean
}) {
  const { t } = useI18n()

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-[length:var(--conversation-caption-font-size)] text-muted-foreground">
        {vault.configured ? 'Configured in Windows Vault' : 'Not configured (Windows Vault)'}
      </span>
      <div className="flex items-center gap-1">
        {showRemove && vault.configured && (
          <Button
            aria-label={t.settings.credentials.remove}
            className="text-muted-foreground hover:text-destructive"
            disabled={vault.busy}
            onClick={() => void vault.remove()}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <Trash2 />
          </Button>
        )}
        <Button
          className="h-8"
          disabled={vault.busy}
          onClick={() => void vault.promptSet()}
          size="sm"
          type="button"
        >
          {vault.busy ? <Loader2 className="animate-spin" /> : <KeyRound />}
          {vault.configured ? 'Replace key' : 'Add key'}
        </Button>
      </div>
    </div>
  )
}
