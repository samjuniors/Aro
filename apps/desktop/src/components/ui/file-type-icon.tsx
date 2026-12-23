import { Codicon, type CodiconProps } from '@/components/ui/codicon'
import { codiconForFilename, codiconForLanguage } from '@/lib/markdown-code'

export interface FileTypeIconProps extends Omit<CodiconProps, 'name'> {
  /** A code-fence language tag (e.g. `ts`, `json`). Used when no `path`. */
  language?: string
  /** A file path or bare name; its extension selects the icon. Wins over `language`. */
  path?: string
}

/**
 * Icon for a file or code language, resolved through the one mapping shared
 * with code blocks (`codiconForFilename` / `codiconForLanguage`). Pass a `path`
 * for file rows or a `language` for fenced code.
 */
export function FileTypeIcon({ language, path, ...props }: FileTypeIconProps) {
  const name = path ? codiconForFilename(path) : codiconForLanguage(language)

  return <Codicon name={name} {...props} />
}
