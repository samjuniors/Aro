import './setup-frame.css'

import { type ReactNode, useEffect } from 'react'

import { LogoMark } from '@/aro/Icons'
import { useI18n } from '@/i18n'

interface SetupFrameProps {
  children: ReactNode
  stage: 'runtime' | 'provider' | 'workspace'
  title: string
  description?: string
  action?: ReactNode
  /** Shown above the heading: the first-run mark. */
  hero?: ReactNode
  resizeWindow?: boolean
  expanded?: boolean
}

let activeSetupFrames = 0

/** Native bounds belong to Electron; manual provider settings never resize it. */
export function SetupFrame({
  children,
  stage,
  title,
  description,
  action,
  hero,
  resizeWindow = true,
  expanded = false
}: SetupFrameProps) {
  const { t } = useI18n()

  useEffect(() => {
    if (!resizeWindow) {return}

    const setupWindow = window.hermesDesktop?.setupWindow

    if (!setupWindow) {return}

    if (activeSetupFrames++ === 0) {
      void setupWindow
        .enter()
        .then(material => {
          if (activeSetupFrames > 0 && material) {document.documentElement.dataset.aroSetupNative = ''}
        })
        .catch(() => undefined)
    }

    return () => {
      activeSetupFrames--
      queueMicrotask(() => {
        if (activeSetupFrames === 0) {
          delete document.documentElement.dataset.aroSetupNative
          setupWindow.leave()
        }
      })
    }
  }, [resizeWindow])

  useEffect(() => {
    if (resizeWindow && expanded) {window.hermesDesktop?.setupWindow?.grow()}
  }, [expanded, resizeWindow])

  const steps = [t.onboarding.runtimeStep, t.onboarding.providerStep, t.onboarding.workspaceStep]
  const current = STAGE_INDEX[stage]

  return (
    <section
      aria-label={t.onboarding.setupLabel}
      className="aro-setup-frame"
      data-expanded={expanded || undefined}
      data-stage={stage}
    >
      <header className="aro-setup-top">
        <span aria-hidden="true" className="aro-setup-wordmark">
          <LogoMark size={20} />
          <span>Aro</span> {/* i18n-allow: brand */}
        </span>
        <ol aria-label={t.onboarding.setupLabel} className="aro-setup-steps">
          {steps.map((label, index) => (
            <li
              aria-current={index === current ? 'step' : undefined}
              data-state={index < current ? 'done' : index === current ? 'current' : 'next'}
              key={label}
            >
              {label}
            </li>
          ))}
        </ol>
        {action ? <div className="aro-setup-close">{action}</div> : null}
      </header>
      <div className="aro-setup-task" key={stage}>
        {hero}
        {title ? (
          <header className="aro-setup-heading">
            <h1>{title}</h1>
            {description ? <p>{description}</p> : null}
          </header>
        ) : null}
        {children}
      </div>
    </section>
  )
}

const STAGE_INDEX: Record<SetupFrameProps['stage'], number> = { runtime: 0, provider: 1, workspace: 2 }
