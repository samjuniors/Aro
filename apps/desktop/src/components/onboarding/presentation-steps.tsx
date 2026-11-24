import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { FileText, Monitor, Moon, Sun, Terminal } from '@/lib/icons'
import { setInterfaceMode } from '@/store/interface-mode'
import { setToolViewMode } from '@/store/tool-view'
import { type ThemeMode, useTheme } from '@/themes/context'

interface PresentationStepsProps {
  onComplete: () => void
}

type Step = 'purpose' | 'detail' | 'appearance'

const STEPS: readonly Step[] = ['purpose', 'detail', 'appearance']

const MODES: ReadonlyArray<{ Icon: typeof Sun; id: ThemeMode }> = [
  { id: 'system', Icon: Monitor },
  { id: 'light', Icon: Sun },
  { id: 'dark', Icon: Moon }
]

/** Presentation choices only: no changes to model tools, prompts or capabilities. */
export function PresentationSteps({ onComplete }: PresentationStepsProps) {
  const { t } = useI18n()
  const { mode, setMode } = useTheme()
  const [step, setStep] = useState<Step>('purpose')
  const [purpose, setPurpose] = useState<{ office: boolean; coding: boolean }>({ office: false, coding: false })
  const [detail, setDetail] = useState<'results' | 'important' | 'full' | null>(null)
  const copy = t.onboarding
  const index = STEPS.indexOf(step)

  const togglePurpose = (kind: keyof typeof purpose) =>
    setPurpose(previous => ({ ...previous, [kind]: !previous[kind] }))

  const options =
    step === 'purpose'
      ? [
          {
            title: copy.officeTitle,
            description: copy.officeDescription,
            Icon: FileText,
            selected: purpose.office,
            select: () => togglePurpose('office')
          },
          {
            title: copy.codingTitle,
            description: copy.codingDescription,
            Icon: Terminal,
            selected: purpose.coding,
            select: () => togglePurpose('coding')
          }
        ]
      : step === 'detail'
        ? [
            {
              title: copy.resultsTitle,
              description: copy.resultsDescription,
              Icon: FileText,
              selected: detail === 'results',
              select: () => setDetail('results')
            },
            {
              title: copy.importantTitle,
              description: copy.importantDescription,
              Icon: FileText,
              selected: detail === 'important',
              select: () => setDetail('important')
            },
            {
              title: copy.fullTitle,
              description: copy.fullDescription,
              Icon: Terminal,
              selected: detail === 'full',
              select: () => setDetail('full')
            }
          ]
        : MODES.map(({ Icon, id }) => ({
            title: t.settings.modeOptions[id].label,
            description: t.settings.modeOptions[id].description,
            Icon,
            selected: mode === id,
            // Applies live so the choice is visible before Continue; the theme
            // context persists it exactly as the Settings toggle does.
            select: () => setMode(id)
          }))

  const complete = () => {
    // Full detail needs Advanced because Simple shadows technical tool output.
    const advanced = detail === 'full' || (detail === 'important' && purpose.coding)

    setToolViewMode(detail === 'full' ? 'technical' : 'product')
    setInterfaceMode(advanced ? 'advanced' : 'simple')
    onComplete()
  }

  const heading =
    step === 'purpose' ? copy.purposeTitle : step === 'detail' ? copy.detailTitle : t.aroOnboarding.appearanceTitle

  const description =
    step === 'purpose'
      ? copy.purposeDescription
      : step === 'detail'
        ? copy.detailDescription
        : t.aroOnboarding.appearanceDescription

  // Purpose allows both answers, so it is a multi-select; the others are one-of-N.
  const single = step !== 'purpose'
  const last = index === STEPS.length - 1

  return (
    <div className="aro-setup-introduction">
      <header>
        <p aria-live="polite">{t.aroOnboarding.stepOf(index + 1, STEPS.length)}</p>
        <h1>{heading}</h1>
        <p>{description}</p>
      </header>
      <div
        aria-label={heading}
        className="aro-setup-tiles"
        data-count={options.length}
        role={single ? 'radiogroup' : 'group'}
      >
        {options.map(({ title, description: tileDescription, Icon, selected, select }) => (
          <button
            aria-checked={single ? selected : undefined}
            aria-pressed={single ? undefined : selected}
            className="aro-setup-tile"
            key={title}
            onClick={select}
            role={single ? 'radio' : undefined}
            type="button"
          >
            <Icon aria-hidden="true" className="size-10" />
            <h2>{title}</h2>
            <p>{tileDescription}</p>
          </button>
        ))}
      </div>
      <footer>
        {index > 0 ? (
          <button className="aro-setup-back" onClick={() => setStep(STEPS[index - 1]!)} type="button">
            {t.common.back}
          </button>
        ) : (
          <span />
        )}
        <Button
          className="aro-setup-primary"
          disabled={step !== 'appearance' && !options.some(option => option.selected)}
          onClick={() => (last ? complete() : setStep(STEPS[index + 1]!))}
        >
          {last ? copy.workspaceAction : t.common.continue}
        </Button>
        <button className="aro-setup-back" onClick={onComplete} type="button">
          {copy.skipSetup}
        </button>
      </footer>
    </div>
  )
}
