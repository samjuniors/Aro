import { useStore } from '@nanostores/react'
import { useNavigate } from 'react-router'

import { openSession } from '@/app/open-session'
import { useI18n } from '@/i18n'
import { sessionTitle } from '@/lib/chat-runtime'
import { $sessions } from '@/store/session'
import { $sessionDotStateById } from '@/store/session-dot-state'
import { $attentionSessionIds } from '@/store/session-states'

/** Home cards under the composer: tasks that wait on an answer, then finished ones to review. */
export function WaitingOnYou() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const sessions = useStore($sessions)
  const attention = useStore($attentionSessionIds)
  const dots = useStore($sessionDotStateById)
  const waiting = new Set(attention)

  const cards = [
    ...sessions.filter(s => waiting.has(s.id)).map(s => ({ s, tone: 'needs' as const })),
    ...sessions.filter(s => !waiting.has(s.id) && dots[s.id] === 'unread').map(s => ({ s, tone: 'review' as const }))
  ].slice(0, 3)

  if (!cards.length) {
    return null
  }

  return (
    <section aria-label={t.aroHome.waitingOnYou} className="aro-waiting" data-slot="aro-waiting-on-you">
      <p className="aro-waiting-title">{t.aroHome.waitingOnYou}</p>
      <div className="aro-waiting-grid">
        {cards.map(({ s, tone }) => (
          <button
            className="aro-waiting-card"
            data-tone={tone}
            key={s.id}
            onClick={() => openSession(s.id, navigate)}
            type="button"
          >
            <span className="aro-waiting-state">
              <i aria-hidden="true" />
              {tone === 'needs' ? t.aroHome.needsAnswer : t.aroHome.readyToReview}
            </span>
            <span className="aro-waiting-name">{sessionTitle(s) || s.id}</span>
            {s.preview ? <span className="aro-waiting-sub">{s.preview}</span> : null}
          </button>
        ))}
      </div>
    </section>
  )
}
