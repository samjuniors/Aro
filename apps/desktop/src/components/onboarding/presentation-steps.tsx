import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { FileText, Terminal } from '@/lib/icons'
import { setInterfaceMode } from '@/store/interface-mode'
import { setToolViewMode } from '@/store/tool-view'

interface PresentationStepsProps {
  onComplete: () => void
}

/** Presentation choices only: no changes to model tools, prompts or capabilities. */
export function PresentationSteps({ onComplete }: PresentationStepsProps) {
  const { t } = useI18n()
  const [step, setStep] = useState<'purpose' | 'detail'>('purpose')
  const [purpose, setPurpose] = useState<{ office: boolean; coding: boolean }>({ office: false, coding: false })
  const [detail, setDetail] = useState<'results' | 'important' | 'full' | null>(null)
  const copy = t.onboarding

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
      : [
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

  const complete = () => {
    // Full detail needs Advanced because Simple shadows technical tool output.
    const advanced = detail === 'full' || (detail === 'important' && purpose.coding)
    setInterfaceMode('advanced')
    setToolViewMode(detail === 'full' ? 'technical' : 'product')

    if (!advanced) {setInterfaceMode('simple')}
    onComplete()
  }

  return (
    <div className="aro-setup-introduction">
      <header>
        <h1>{step === 'purpose' ? copy.purposeTitle : copy.detailTitle}</h1>
        <p>{step === 'purpose' ? copy.purposeDescription : copy.detailDescription}</p>
      </header>
      <div className="aro-setup-tiles" data-count={options.length}>
        {options.map(({ title, description, Icon, selected, select }) => (
          <button aria-pressed={selected} className="aro-setup-tile" key={title} onClick={select} type="button">
            <Icon aria-hidden="true" className="size-10" />
            <h2>{title}</h2>
            <p>{description}</p>
          </button>
        ))}
      </div>
      <footer>
        {step === 'detail' ? (
          <button className="aro-setup-back" onClick={() => setStep('purpose')} type="button">
            {t.common.back}
          </button>
        ) : (
          <span />
        )}
        <Button
          className="aro-setup-primary"
          disabled={!options.some(option => option.selected)}
          onClick={() => (step === 'purpose' ? setStep('detail') : complete())}
        >
          {step === 'purpose' ? t.common.continue : copy.workspaceAction}
        </Button>
        <button className="aro-setup-back" onClick={onComplete} type="button">
          {copy.skipSetup}
        </button>
      </footer>
    </div>
  )
}
