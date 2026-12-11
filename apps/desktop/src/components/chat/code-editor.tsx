import { type ComponentProps, lazy, Suspense } from 'react'

import type { CodeEditor as CodeEditorImpl } from './code-editor-impl'

export type { CodeEditorApi } from './code-editor-impl'

// CodeMirror and its language data are ~300 KB; load them with the first editor, not at startup.
const LazyCodeEditor = lazy(() => import('./code-editor-impl').then(m => ({ default: m.CodeEditor })))

export function CodeEditor(props: ComponentProps<typeof CodeEditorImpl>) {
  return (
    <Suspense fallback={null}>
      <LazyCodeEditor {...props} />
    </Suspense>
  )
}
