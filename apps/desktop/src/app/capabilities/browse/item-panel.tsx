import { type ReactNode, useEffect, useRef } from 'react'

import { Button } from '@/components/ui/button'
import type { ProfileScope } from '@/hermes'
import { useI18n } from '@/i18n'
import { X } from '@/lib/icons'
import type { SkillHubInstalledEntry } from '@/types/hermes'

import { CancelHubInstall, HubSkillChanges, HubSkillReview } from '../skills/hub-skill'
import { InstalledSkillText } from '../skills/skill-detail'

import { type CatalogItem, examplesFor, startText } from './catalog'
import { CatalogMark } from './catalog-row'

export interface HubInstall {
  entry: SkillHubInstalledEntry
  identifier: string
}

/** Everything about one item, whatever its type: what to ask it, what it needs, and its own controls. */
export function ItemPanel({
  actions,
  hub,
  item,
  onChanged,
  onClose,
  onTry,
  profile
}: {
  actions: ReactNode
  /** Set when this skill came from the Skills Hub, so it can be updated or removed here. */
  hub?: HubInstall
  item: CatalogItem
  onChanged: () => void
  onClose: () => void
  /** Absent when a task cannot start from here (another profile, or a dialog). */
  onTry?: (text: string) => void
  profile: ProfileScope
}) {
  const { t } = useI18n()
  const copy = t.pluginsPage
  const headingRef = useRef<HTMLHeadingElement>(null)
  const examples = examplesFor(item)
  const ready = item.added && item.enabled && onTry !== undefined

  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [item.key])

  const auth = item.card?.ways.local?.authType
  const needsKey = item.card?.ways.local?.needsEnv === true

  const facts: [string, string][] = [
    [copy.factType, copy.kind[item.kind]],
    ...(item.card
      ? ([
          [
            copy.factNeeds,
            needsKey || auth === 'apiKey'
              ? copy.needsKey
              : auth === 'oauth' || item.card.ways.hosted
                ? copy.needsSignIn
                : copy.needsNothing
          ]
        ] satisfies [string, string][])
      : []),
    ...(item.source ? ([[copy.factSource, item.source]] satisfies [string, string][]) : []),
    ...(item.identifier && !item.added
      ? ([[copy.factSecurity, copy.securityPending]] satisfies [string, string][])
      : [])
  ]

  return (
    <aside
      aria-label={item.title}
      className="absolute inset-0 z-20 flex min-h-0 flex-col bg-(--ui-chat-surface-background) @4xl:static @4xl:w-[24.25rem] @4xl:shrink-0 @4xl:border-s @4xl:border-(--ui-stroke-tertiary)"
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <header className="flex shrink-0 items-start gap-3 px-5 pt-1 pb-3">
        <CatalogMark item={item} />
        <h2
          className="min-w-0 flex-1 self-center text-aro-lg font-semibold wrap-anywhere text-foreground outline-none"
          ref={headingRef}
          tabIndex={-1}
        >
          {item.title}
        </h2>
        <Button aria-label={t.common.close} onClick={onClose} size="icon-sm" variant="ghost">
          <X className="size-4" />
        </Button>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-5 overflow-y-auto overscroll-contain px-5 pb-6">
        {item.description ? <p className="text-aro-md text-(--ui-text-secondary)">{item.description}</p> : null}

        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {item.identifier ? <CancelHubInstall identifier={item.identifier} profile={profile} /> : null}
        </div>

        {examples.length > 0 ? (
          <section className="grid gap-2">
            <h3 className="text-aro-md font-medium text-foreground">{copy.tryAsking}</h3>
            {examples.map(example => (
              <button
                className="ms-6 rounded-panel bg-(--ui-bg-quaternary) px-3 py-2 text-start text-aro-md text-foreground transition-colors enabled:hover:bg-(--chrome-action-hover) focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default motion-reduce:transition-none"
                disabled={!ready}
                key={example}
                onClick={() => onTry?.(startText(item, example))}
                type="button"
              >
                {example}
              </button>
            ))}
            {item.added ? null : <p className="ms-6 text-aro-sm text-(--ui-text-tertiary)">{copy.addFirst}</p>}
          </section>
        ) : null}

        <section className="grid gap-2">
          <h3 className="text-aro-md font-medium text-foreground">{item.added ? copy.about : copy.beforeAdding}</h3>
          <dl className="grid gap-1 text-aro-sm">
            {facts.map(([label, value]) => (
              <div className="flex gap-3" key={label}>
                <dt className="w-20 shrink-0 text-(--ui-text-tertiary)">{label}</dt>
                <dd className="min-w-0 wrap-anywhere text-(--ui-text-secondary)">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {hub ? (
          <HubSkillChanges
            entry={hub.entry}
            identifier={hub.identifier}
            key={hub.identifier}
            onChanged={onChanged}
            profile={profile}
            title={item.title}
          />
        ) : null}

        {item.skill ? (
          <InstalledSkillText name={item.skill.name} profile={profile} />
        ) : item.identifier ? (
          <HubSkillReview identifier={item.identifier} profile={profile} />
        ) : null}
      </div>
    </aside>
  )
}
