import { useStore } from '@nanostores/react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import {
  $codeFontFamily,
  CODE_FONT_SUGGESTIONS,
  resolveCodeFontFamily,
  setCodeFontFamily
} from '@/themes/code-font'

import { ComboboxInput } from './combobox-input'
import { ListRow } from './primitives'

export function CodeFontSetting() {
  const { t } = useI18n()
  const copy = t.settings.appearance
  const codeFont = useStore($codeFontFamily)
  const [draft, setDraft] = useState<string | null>(null)

  const value = draft !== null ? draft : codeFont

  const update = (next: string) => {
    setDraft(next)
    setCodeFontFamily(next)
  }

  const reset = () => {
    setDraft('')
    setCodeFontFamily('')
  }

  return (
    <ListRow
      below={
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-3">
            <ComboboxInput
              aria-label={copy.codeFontTitle}
              className="flex-1"
              onChange={update}
              options={CODE_FONT_SUGGESTIONS}
              placeholder={copy.codeFontPlaceholder}
              renderOption={font => (
                <span style={{ fontFamily: resolveCodeFontFamily(font) }}>{font}</span>
              )}
              value={value}
            />
            <Button disabled={!value} onClick={reset} size="inline" variant="text">
              {copy.codeFontReset}
            </Button>
          </div>
          <div
            aria-label={copy.codeFontPreview}
            className="overflow-hidden px-1 py-2 text-sm text-(--ui-text-secondary)"
            style={{ fontFamily: resolveCodeFontFamily(value) }}
          >
            <span className="mr-2 text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
              {copy.codeFontPreview}
            </span>
            <span>const aro = {"{ consistent: true, font: 'JetBrains Mono' }"};</span>
          </div>
        </div>
      }
      description={copy.codeFontDesc}
      title={copy.codeFontTitle}
      wide
    />
  )
}
