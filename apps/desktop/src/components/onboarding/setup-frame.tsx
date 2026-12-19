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

  return (
    <section
      aria-label={t.onboarding.setupLabel}
      className="aro-setup-frame"
      data-expanded={expanded || undefined}
      data-stage={stage}
    >
      <div aria-hidden="true" className="aro-setup-wordmark">
        <LogoMark size={36} />
        <span>OLYQA</span> {/* i18n-allow: brand */}
      </div>
      {action ? <div className="aro-setup-close">{action}</div> : null}
      <div className="aro-setup-task">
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
