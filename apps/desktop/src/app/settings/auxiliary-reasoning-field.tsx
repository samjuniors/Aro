import { REASONING_EFFORT_VALUES } from '@hermes/shared'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'

import { CONTROL_TEXT } from './constants'

interface AuxiliaryReasoningFieldProps {
  taskLabel: string
  reasoningSupported?: boolean
  value: string
  onChange: (value: string) => void
}

// The owner keys this field by task/provider/model so disclosure cannot follow
// a different model while the draft's saved effort remains intact.
export function AuxiliaryReasoningField({
  taskLabel,
  reasoningSupported,
  value,
  onChange
}: AuxiliaryReasoningFieldProps) {
  const { t } = useI18n()
  const m = t.settings.model
  const [disclosed, setDisclosed] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (disclosed) {
      trigger.current?.focus()
    }
  }, [disclosed])

  return (
    <div className="grid gap-2 text-xs">
      {reasoningSupported === false && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{m.reasoningUnsupported}</span>
          {!disclosed && (
            <Button className="h-auto p-0" onClick={() => setDisclosed(true)} size="sm" variant="link">
              {m.editReasoningOverride}
            </Button>
          )}
        </div>
      )}
      {(reasoningSupported !== false || disclosed) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">{m.reasoning}</span>
          <Select onValueChange={onChange} value={value}>
            <SelectTrigger
              aria-label={`${taskLabel} reasoning effort`}
              className={cn('min-w-32', CONTROL_TEXT)}
              ref={trigger}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__inherit__">{m.inheritMainEffort}</SelectItem>
              {REASONING_EFFORT_VALUES.map(effort => (
                <SelectItem key={effort} value={effort}>
                  {effort === 'none' ? m.reasoningOff : t.shell.modelOptions[effort]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  )
}
