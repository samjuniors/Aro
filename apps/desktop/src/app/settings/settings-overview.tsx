import { useStore } from '@nanostores/react'

import { useI18n } from '@/i18n'
import {
  Bell,
  Brain,
  ChevronRight,
  Cpu,
  FolderOpen,
  type IconComponent,
  Info,
  KeyRound,
  Palette,
  PawPrint,
  Search,
  ShieldLock,
  Starmap,
  Wrench
} from '@/lib/icons'
import { $localModelsEnabled } from '@/store/local-models-flag'
import { $petInfo } from '@/store/pet'

import { MinimalThemeModeToggle } from './minimal-theme-mode-toggle'
import { ListRow, SettingsContent, SettingsGroup } from './primitives'
import type { SettingsView } from './types'

interface OverviewDestination {
  description: string
  icon: IconComponent
  label: string
  page?: string
  view: SettingsView
}

function OverviewRows({
  items,
  onOpen
}: {
  items: readonly OverviewDestination[]
  onOpen: (view: SettingsView, page?: string) => void
}) {
  return (
    <>
      {items.map(item => (
        <ListRow
          action={
            <button
              aria-label={`Open ${item.label}`}
              className="inline-flex min-h-8 items-center gap-1 rounded-control px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-(--chrome-action-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
              onClick={() => onOpen(item.view, item.page)}
              type="button"
            >
              Open
              <ChevronRight aria-hidden className="size-3.5" />
            </button>
          }
          description={item.description}
          key={item.view + (item.page ?? '')}
          title={
            <span className="inline-flex items-center gap-2">
              <item.icon aria-hidden className="size-4 text-(--ui-text-secondary)" />
              {item.label}
            </span>
          }
        />
      ))}
    </>
  )
}

/**
 * The calm landing view for Aro Settings: common tasks first, optional
 * capabilities only when known available, and advanced controls out of the
 * main flow. All links navigate to the EXISTING settings pages.
 *
 * No claimed model connection, microphone permission, provider validity or
 * runtime security policy is inferred from local presentation flags.
 */
export function SettingsOverview({
  onOpen,
  onSearch
}: {
  onOpen: (view: SettingsView, page?: string) => void
  onSearch: () => void
}) {
  const { t } = useI18n()
  const localModelsAvailable = useStore($localModelsEnabled)
  const pet = useStore($petInfo)

  const daily: OverviewDestination[] = [
    {
      label: t.settings.sections.model,
      description: 'Choose your main coding model and fallback.',
      icon: Cpu,
      view: 'config:model',
      page: 'main'
    },
    {
      label: t.settings.nav.accountsAndProviders,
      description: 'Connect model providers and manage sign-in.',
      icon: KeyRound,
      view: 'providers'
    },
    {
      label: t.settings.sections.workspace,
      description: 'Choose where Aro works and which projects it discovers.',
      icon: FolderOpen,
      view: 'config:workspace',
      page: 'projects'
    },
    {
      label: t.settings.sections.safety,
      description: 'Inspect approval preferences and agent boundaries.',
      icon: ShieldLock,
      view: 'config:safety',
      page: 'approvals'
    }
  ]

  const personal: OverviewDestination[] = [
    {
      label: t.settings.sections.appearance,
      description: 'Theme, typography, contrast and motion.',
      icon: Palette,
      view: 'config:appearance',
      page: 'theme'
    },
    {
      label: t.settings.subpages.appearancePet,
      description: pet.enabled
        ? 'Customize your selected pet, voice control and shared Aro presence.'
        : 'Choose the minimal presence or an optional pet; configure voice separately.',
      icon: PawPrint,
      view: 'config:appearance',
      page: 'pet'
    },
    {
      label: t.settings.nav.notifications,
      description: 'Tune notifications without changing task behavior.',
      icon: Bell,
      view: 'notifications',
      page: 'alerts'
    }
  ]

  const deeper: OverviewDestination[] = [
    {
      label: t.settings.sections.memory,
      description: 'Review persistence, retention and context controls.',
      icon: Brain,
      view: 'config:memory',
      page: 'persistent'
    },
    ...(localModelsAvailable
      ? [
          {
            label: t.settings.nav.providerLocalModels,
            description: 'Configure local models available on this device.',
            icon: Cpu,
            view: 'providers' as SettingsView,
            page: 'local'
          }
        ]
      : []),
    {
      label: t.settings.sections.advanced,
      description: 'Developer controls, diagnostics and optional execution tuning.',
      icon: Wrench,
      view: 'config:advanced',
      page: 'desktop'
    },
    {
      label: t.settings.nav.about,
      description: 'Aro version, updates and installation controls.',
      icon: Info,
      view: 'about',
      page: 'updates'
    }
  ]

  return (
    <SettingsContent>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3 pt-2">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-(--ui-text-tertiary)">
            <Starmap aria-hidden className="size-3.5" />
            Aro
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">Your settings</h2>
          <p className="max-w-xl text-sm leading-relaxed text-(--ui-text-secondary)">
            Everyday controls upfront. Other capabilities appear when supported, with the full settings catalog always
            searchable.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <MinimalThemeModeToggle />
          <button
            className="inline-flex min-h-9 items-center gap-2 rounded-control border border-(--ui-stroke-secondary) bg-(--ui-bg-card) px-3 text-xs text-(--ui-text-secondary) transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
            onClick={onSearch}
            type="button"
          >
            <Search aria-hidden className="size-3.5" />
            Search all settings
          </button>
        </div>
      </div>

      <SettingsGroup description="The settings you are most likely to change." title="Start here">
        <OverviewRows items={daily} onOpen={onOpen} />
      </SettingsGroup>

      <SettingsGroup
        description="The interface belongs to Aro, including optional pet and voice presentation."
        title="Make Aro yours"
      >
        <OverviewRows items={personal} onOpen={onOpen} />
      </SettingsGroup>

      <SettingsGroup
        description="Available without putting technical controls on your home screen."
        title="Explore when needed"
      >
        <OverviewRows items={deeper} onOpen={onOpen} />
      </SettingsGroup>

      <p className="pb-6 text-xs leading-relaxed text-(--ui-text-tertiary)">
        Aro is the product. External agent backends and integrations are managed separately in their relevant
        connections and capabilities pages.
      </p>
    </SettingsContent>
  )
}
