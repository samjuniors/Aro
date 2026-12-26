import { useStore } from '@nanostores/react'
import { useEffect } from 'react'

import { openPullRequest } from '@/app/chat/pr-tag'
import { IconCheck, IconExternal, IconPullRequest, IconSpinner, IconX } from '@/aro/Icons'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useI18n } from '@/i18n'
import { $prChecksByCwd, CHECK_ORDER, checksIn, checksState, refreshPrChecks } from '@/store/pr-checks'

const RUNNING_MS = 20_000
const SETTLED_MS = 90_000

const STATE_ICON = { cancel: IconX, fail: IconX, none: null, pass: IconCheck, pending: IconSpinner, skipping: null }

function StateIcon({ state }: { state: keyof typeof STATE_ICON }) {
  const Icon = STATE_ICON[state]

  return (
    <span aria-hidden="true" className="aro-pr-state" data-state={state}>
      {Icon && (
        <Icon className={state === 'pending' ? 'animate-spin motion-reduce:animate-none' : undefined} size={12} />
      )}
    </span>
  )
}

/** The branch's pull request and how its CI is doing. Opens the list of checks, each a link to its own log. */
export function PrChecksChip({ busy, cwd }: { busy: boolean; cwd: string }) {
  const { t } = useI18n()
  const c = t.aroWorkStrip
  const entry = useStore($prChecksByCwd)[cwd]
  const pr = entry?.pr
  const state = checksState(entry?.checks ?? [])

  // Asks when the task opens, when a turn starts or ends (it may have pushed) and when the window comes back.
  useEffect(() => {
    if (!cwd) {
      return
    }

    const ask = () => {
      if (document.visibilityState !== 'hidden') {
        void refreshPrChecks(cwd)
      }
    }

    ask()
    window.addEventListener('focus', ask)

    return () => window.removeEventListener('focus', ask)
  }, [busy, cwd])

  // Then keeps up with an open one: often while checks run, rarely once they are done.
  const every = pr?.state === 'open' ? (state === 'pending' ? RUNNING_MS : SETTLED_MS) : 0

  useEffect(() => {
    if (!every) {
      return
    }

    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void refreshPrChecks(cwd)
      }
    }, every)

    return () => clearInterval(timer)
  }, [cwd, every])

  if (!pr) {
    return null
  }

  const counts = CHECK_ORDER.map(bucket => ({ bucket, count: checksIn(entry.checks, bucket).length })).filter(
    ({ count }) => count > 0
  )

  const summary = counts.map(({ bucket, count }) => c.checks[bucket](count)).join(' · ')

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-label={[c.pr(pr.number), summary].filter(Boolean).join(': ')}
          className="aro-work-tasks"
          data-aro-pr={pr.state}
          type="button"
        >
          <IconPullRequest size={13} />
          <span className="tabular-nums">#{pr.number}</span>
          {state !== 'none' && <StateIcon state={state} />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="aro-pr-card" side="top">
        <button className="aro-pr-row" onClick={() => openPullRequest(pr)} type="button">
          <span className="aro-pr-name">
            <strong>{pr.title}</strong>
            <small>{summary || c.noChecks}</small>
          </span>
          <IconExternal aria-label={c.openPr} size={13} />
        </button>
        {counts.length > 0 && (
          <ul>
            {counts.flatMap(({ bucket }) =>
              checksIn(entry.checks, bucket).map((check, index) => (
                <li key={`${bucket}:${check.workflow}:${check.name}:${index}`}>
                  <button
                    aria-label={`${check.name}, ${c.checks[bucket](1)}`}
                    className="aro-pr-row"
                    disabled={!check.url}
                    onClick={() => void window.hermesDesktop?.openExternal?.(check.url)}
                    type="button"
                  >
                    <StateIcon state={bucket} />
                    <span className="aro-pr-name">{check.name}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}
