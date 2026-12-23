import { useStore } from '@nanostores/react'
import { type ComponentProps, type ReactElement, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ProfileGlyph } from '@/components/ui/profile-glyph'
import { useI18n } from '@/i18n'
import { triggerHaptic } from '@/lib/haptics'
import { Loader2 } from '@/lib/icons'
import { resolveProfileColor } from '@/lib/profile-color'
import { cn } from '@/lib/utils'
import {
  $activeConnectionId,
  $connectionsRegistry,
  $hasMultipleConnections,
  selectConnection
} from '@/store/connections'
import { $fleetRoster } from '@/store/fleet-roster'
import { notifyError } from '@/store/notifications'
import {
  $activeGatewayProfile,
  $profileColors,
  $profileCreateRequest,
  $profileOrder,
  $profiles,
  $showAllProfiles,
  ALL_PROFILES,
  normalizeProfileKey,
  profileLabel,
  refreshActiveProfile,
  refreshProfiles,
  selectProfile,
  setShowAllProfiles,
  sortByProfileOrder
} from '@/store/profile'
import { runImportProfileFlow } from '@/store/profile-share'

import { CreateProfileDialog } from '../../profiles/create-profile-dialog'
import { PROFILES_ROUTE } from '../../routes'

import { FleetGatewayMenuGroup } from './fleet-gateway-menu-group'
import { buildRestGroups, type FleetAgent, fleetRouteKey } from './fleet-rail'
import { useLocalDeviceSwitch } from './local-device-switch'
import { useFleetRoster } from './use-fleet-roster'
import { useProfilePrewarm } from './use-profile-prewarm'

/**
 * The profile picker that sits beside the gateway switcher in the statusbar
 * while the colored rail is hidden — the same choices the rail offers (this
 * gateway's profiles, every other gateway's agents in fleet mode, new / import
 * / manage) in a dropdown that reads like its neighbour. The rail keeps the
 * gestures that need squares (drag-order, hold-to-recolor); this is the
 * plain-dropdown door for people who run profiles as bots and don't want a
 * strip of them.
 */
export function ProfileSwitcher({
  className,
  compact = false,
  trigger,
  menuHeader,
  menuFooter,
  menuSide = 'top',
  menuClassName,
  variant
}: {
  className?: string
  compact?: boolean
  trigger?: ReactElement
  menuHeader?: ReactNode
  menuFooter?: ReactNode
  menuSide?: ComponentProps<typeof DropdownMenuContent>['side']
  menuClassName?: string
  variant?: 'card' | 'compact' | 'dropdown'
}) {
  const { t } = useI18n()
  const p = t.profiles
  const navigate = useNavigate()
  const profiles = useStore($profiles)
  const order = useStore($profileOrder)
  const colors = useStore($profileColors)
  const gatewayProfile = useStore($activeGatewayProfile)
  const showAll = useStore($showAllProfiles)
  const multipleConnections = useStore($hasMultipleConnections)
  const registry = useStore($connectionsRegistry)
  const activeConnectionId = useStore($activeConnectionId)
  const roster = useStore($fleetRoster)
  const [createOpen, setCreateOpen] = useState(false)
  const [pendingRoute, setPendingRoute] = useState<null | string>(null)
  const { dialog: localDeviceDialog, request: requestLocalDevice } = useLocalDeviceSwitch()

  useFleetRoster(multipleConnections)

  // The `profile.create` hotkey bumps this request atom; the rail answers it
  // while mounted, so with the rail hidden this picker owns the dialog instead.
  const createRequest = useStore($profileCreateRequest)
  const lastCreateRef = useRef(createRequest)

  // eslint-disable-next-line no-restricted-syntax -- legitimate non-atom ref write (see eslint rule comment)
  useEffect(() => {
    if (createRequest === lastCreateRef.current) {
      return
    }

    lastCreateRef.current = createRequest
    setCreateOpen(true)
  }, [createRequest])

  const connections = registry?.connections

  const restGroups = useMemo(
    () =>
      multipleConnections ? buildRestGroups({ activeConnectionId, connections: connections ?? [], order, roster }) : [],
    [activeConnectionId, connections, multipleConnections, order, roster]
  )

  const activeKey = normalizeProfileKey(gatewayProfile)
  const defaultProfile = profiles.find(profile => profile.is_default)

  const named = sortByProfileOrder(
    profiles.filter(profile => !profile.is_default),
    order
  )

  const ordered = defaultProfile ? [defaultProfile, ...named] : named
  const active = showAll ? undefined : profiles.find(profile => normalizeProfileKey(profile.name) === activeKey)
  const value = showAll ? ALL_PROFILES : (active?.name ?? '')

  const choose = (name: string) => {
    triggerHaptic('selection')

    if (name === ALL_PROFILES) {
      setShowAllProfiles(true)
    } else {
      selectProfile(name)
    }
  }

  const commitRestSwitch = (agent: FleetAgent) => {
    const key = fleetRouteKey(agent.connectionId, agent.profile)
    triggerHaptic('selection')
    setPendingRoute(key)

    void selectConnection(agent.connectionId, { profile: agent.profile })
      .catch((error: unknown) => notifyError(error, p.switchConnectionFailed(agent.connectionLabel)))
      .finally(() => setPendingRoute(current => (current === key ? null : current)))
  }

  const switchToRest = (agent: FleetAgent) => {
    if (agent.connectionKind !== 'local') {
      commitRestSwitch(agent)

      return
    }

    const key = fleetRouteKey(agent.connectionId, agent.profile)
    setPendingRoute(key)

    void requestLocalDevice({
      connectionId: agent.connectionId,
      label: agent.connectionLabel,
      profile: agent.profile,
      replaceCenter: agent.profile === 'default'
    }).then(accepted => {
      setPendingRoute(current => (current === key ? null : current))

      if (accepted) {
        commitRestSwitch(agent)
      }
    })
  }

  const triggerLabel = showAll ? p.allProfiles : active ? profileLabel(active) : p.title

  const isCard = variant === 'card'

  return (
    <div
      aria-busy={pendingRoute !== null}
      aria-label={p.title}
      className={cn(
        'shrink overflow-hidden',
        isCard ? 'w-full max-w-full' : compact ? 'h-full max-w-40 min-w-16' : 'max-w-72 min-w-16',
        className
      )}
      data-slot="profile-switcher"
      role="group"
    >
      {/* A profile made outside the app (CLI, another window) shows up the next time the menu opens. */}
      <DropdownMenu onOpenChange={open => void (open && refreshProfiles().catch(() => undefined))}>
        <DropdownMenuTrigger asChild>
          {trigger ??
            (isCard ? (
              <button
                aria-label={`Active profile: ${triggerLabel} — ${p.title}`}
                className="group flex h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-panel px-2 text-xs text-(--ui-text-secondary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground active:scale-[0.99] data-[state=open]:bg-(--ui-control-hover-background) data-[state=open]:text-foreground"
                type="button"
              >
                <span
                  className="relative flex size-6 shrink-0 items-center justify-center rounded-full text-[var(--aro-text-2xs,10px)] font-bold text-white shadow-(--aro-shadow-e1)"
                  style={{ backgroundColor: resolveProfileColor(active?.name ?? 'default', colors) ?? undefined }}
                >
                  {pendingRoute !== null ? (
                    <Loader2 aria-hidden="true" className="size-3 shrink-0 animate-spin text-white" />
                  ) : (
                    (active?.name ?? 'P').slice(0, 2).toUpperCase()
                  )}
                  <span className="absolute -bottom-0.5 -right-0.5 size-[6px] rounded-full bg-emerald-500 ring-1 ring-(--ui-bg-chrome)" />
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium text-foreground leading-tight text-aro-sm">
                    {triggerLabel}
                  </span>
                  <span className="block truncate text-[var(--aro-text-2xs,10px)] text-(--ui-text-tertiary) leading-tight">
                    {active?.is_default ? 'Personal · local' : `${active?.name ?? 'user'}@local`}
                  </span>
                </span>
                <Codicon
                  aria-hidden="true"
                  className="size-3 text-(--ui-text-quaternary) transition-transform group-hover:text-(--ui-text-secondary) shrink-0"
                  name="chevron-down"
                />
              </button>
            ) : (
              <Button
                aria-label={`${p.title}: ${triggerLabel}`}
                className={cn(
                  'w-full min-w-0 justify-between overflow-hidden px-1 text-(--ui-text-secondary) data-[state=open]:bg-(--ui-control-active-background) data-[state=open]:text-foreground',
                  compact && 'h-full min-h-0 rounded-none px-1.5 text-aro-xs font-normal'
                )}
                size="xs"
                type="button"
                variant="ghost"
              >
                <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
                  {pendingRoute !== null ? (
                    <Loader2 aria-hidden="true" className="size-3 shrink-0 animate-spin" />
                  ) : showAll || !active ? (
                    <Codicon aria-hidden="true" className="shrink-0" name="layers" size="0.75rem" />
                  ) : (
                    <ProfileGlyph
                      aria-hidden="true"
                      className="size-3 text-[var(--aro-text-2xs,10px)]"
                      color={resolveProfileColor(active.name, colors)}
                      isDefault={active.is_default}
                      name={active.name}
                    />
                  )}
                  <span className="truncate">{triggerLabel}</span>
                </span>
                <Codicon aria-hidden="true" className="shrink-0 opacity-60" name="chevron-down" size="0.875rem" />
              </Button>
            ))}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className={cn('min-w-56 max-w-72', menuClassName)}
          collisionPadding={8}
          side={menuSide}
        >
          {menuHeader}
          <DropdownMenuRadioGroup onValueChange={choose} value={value}>
            {ordered.map(profile => (
              <ProfileItem
                color={resolveProfileColor(profile.name, colors)}
                isDefault={profile.is_default}
                key={profile.name}
                label={profileLabel(profile)}
                name={profile.name}
              />
            ))}
            {/* Nothing to widen to with one profile: the ALL view only exists
                once a second profile does (the rail hides its toggle then too). */}
            {profiles.length > 1 && (
              <DropdownMenuRadioItem className="min-w-0" value={ALL_PROFILES}>
                <span className="flex min-w-0 items-center gap-1.5">
                  <Codicon aria-hidden="true" className="text-(--ui-text-tertiary)" name="layers" size="0.875rem" />
                  <span className="truncate">{p.allProfiles}</span>
                </span>
              </DropdownMenuRadioItem>
            )}
          </DropdownMenuRadioGroup>
          {restGroups.map(group => (
            <FleetGatewayMenuGroup
              group={group}
              key={group.connectionId}
              onSelect={switchToRest}
              slot="profile-switcher-gateway"
            />
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
            <Codicon aria-hidden="true" name="add" size="0.875rem" />
            <span className="truncate">{p.newProfile}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void runImportProfileFlow()}>
            <Codicon aria-hidden="true" name="cloud-download" size="0.875rem" />
            <span className="truncate">{p.importProfile}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate(PROFILES_ROUTE)}>
            <Codicon aria-hidden="true" name="settings-gear" size="0.875rem" />
            <span className="truncate">{p.manageProfiles}</span>
          </DropdownMenuItem>
          {menuFooter}
        </DropdownMenuContent>
      </DropdownMenu>

      <CreateProfileDialog
        onClose={() => setCreateOpen(false)}
        onCreated={async name => {
          await refreshActiveProfile()
          selectProfile(name)
        }}
        open={createOpen}
        profiles={profiles}
      />
      {localDeviceDialog}
    </div>
  )
}

function ProfileItem({
  color,
  isDefault,
  label,
  name
}: {
  color: null | string
  isDefault: boolean
  label: string
  name: string
}) {
  const { cancelPrewarm, notePointerMove, startPrewarm } = useProfilePrewarm(name)

  return (
    <DropdownMenuRadioItem
      className="min-w-0"
      onPointerEnter={startPrewarm}
      onPointerLeave={cancelPrewarm}
      onPointerMove={notePointerMove}
      value={name}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <ProfileGlyph aria-hidden="true" color={color} isDefault={isDefault} name={name} />
        <span className="truncate">{label}</span>
      </span>
    </DropdownMenuRadioItem>
  )
}
