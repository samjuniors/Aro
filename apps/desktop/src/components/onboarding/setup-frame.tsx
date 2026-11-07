import './setup-frame.css'

import { type ReactNode, useEffect, useMemo } from 'react'

import { LogoMark } from '@/aro/Icons'
import { SegmentedControl, type SegmentedControlOption } from '@/components/ui/segmented-control'
import { useI18n } from '@/i18n'
import { Monitor, Moon, Sun } from '@/lib/icons'
import { type ThemeMode, useTheme } from '@/themes'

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
  const { mode, setMode } = useTheme()

  const modeOptions = useMemo<readonly SegmentedControlOption<ThemeMode>[]>(
    () => [
      { id: 'system', label: t.settings?.modeOptions?.system?.label ?? 'System', icon: Monitor },
      { id: 'light', label: t.settings?.modeOptions?.light?.label ?? 'Light', icon: Sun },
      { id: 'dark', label: t.settings?.modeOptions?.dark?.label ?? 'Dark', icon: Moon }
    ],
    [t.settings?.modeOptions]
  )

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
      <div className="aro-setup-theme-toggle">
        <SegmentedControl
          onChange={setMode}
          options={modeOptions}
          value={mode}
        />
      </div>
      <div aria-hidden="true" className="aro-setup-wordmark">
        <LogoMark size={36} />
        <span>Aro</span>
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
