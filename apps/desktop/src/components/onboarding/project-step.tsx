import { useStore } from '@nanostores/react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { ChevronRight, Loader2 } from '@/lib/icons'
import { isSubmitEnter } from '@/lib/ime'
import { setInterfaceMode } from '@/store/interface-mode'
import { $projectTree, pickProjectFolder } from '@/store/projects'
import { setToolViewMode } from '@/store/tool-view'

const RECENT_LIMIT = 4

/** Last first-run step: choose where OLYQA works. `onDone(dir)` closes onboarding; a dir opens as a project. */
export function ProjectStep({ onDone }: { onDone: (dir?: string) => void }) {
  const { t } = useI18n()
  const copy = t.onboarding
  const tree = useStore($projectTree)
  const recent = tree.filter(p => p.path && !p.isAuto).slice(0, RECENT_LIMIT)
  const [cloneUrl, setCloneUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<null | string>(null)

  const finish = (dir?: string) => {
    // OLYQA is a coding agent: show important steps, with the developer surfaces on.
    setToolViewMode('product')
    setInterfaceMode('advanced')
    onDone(dir)
  }

  const openFolder = async () => {
    const dir = await pickProjectFolder()

    if (dir) {
      finish(dir)
    }
  }

  const clone = async () => {
    const url = cloneUrl.trim()
    const cloneRepository = window.hermesDesktop?.cloneRepository

    if (!url || !cloneRepository || busy) {
      return
    }

    setBusy(true)
    setError(null)

    try {
      const cloned = await cloneRepository(url)

      if (cloned) {
        finish(cloned.path)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
          : String(err)
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="aro-setup-accounts aro-setup-project">
      <div className="aro-setup-copy">
        <h1>{copy.projectTitle}</h1>
        <p>{copy.projectDesc}</p>
      </div>

      <div className="aro-setup-rows">
        {recent.map(project => (
          <button className="aro-setup-row" key={project.id} onClick={() => finish(project.path!)} type="button">
            <span className="aro-setup-row-text">
              <strong>{project.label}</strong>
              <small className="font-mono">{project.path}</small>
            </span>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        ))}
        <button className="aro-setup-row" onClick={() => void openFolder()} type="button">
          <span className="aro-setup-row-text">
            <strong>{copy.projectOpenFolder}</strong>
            <small>{copy.projectOpenFolderDesc}</small>
          </span>
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>

      {window.hermesDesktop?.cloneRepository ? (
        <form
          className="aro-setup-clone"
          onSubmit={event => {
            event.preventDefault()
            void clone()
          }}
        >
          <input
            aria-label={copy.projectCloneLabel}
            onChange={event => setCloneUrl(event.target.value)}
            onKeyDown={event => {
              if (isSubmitEnter(event)) {
                event.preventDefault()
                void clone()
              }
            }}
            placeholder={copy.projectClonePlaceholder}
            spellCheck={false}
            value={cloneUrl}
          />
          <Button disabled={!cloneUrl.trim() || busy} type="submit" variant="secondary">
            {busy ? <Loader2 className="size-4 animate-spin" /> : copy.projectClone}
          </Button>
        </form>
      ) : null}
      {error ? (
        <p className="mt-2 text-center text-aro-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <div className="aro-setup-actions">
        <button className="aro-setup-back" onClick={() => finish()} type="button">
          {copy.projectSkip}
        </button>
      </div>
    </div>
  )
}
