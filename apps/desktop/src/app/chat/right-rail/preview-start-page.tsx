import { useStore } from '@nanostores/react'
import { useEffect, useState } from 'react'

import { $terminalTakeover, runInTerminal, setTerminalTakeover } from '@/app/right-sidebar/store'
import { createTerminal } from '@/app/right-sidebar/terminal/terminals'
import { Codicon } from '@/components/ui/codicon'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { isDesktopFsRemoteMode } from '@/lib/desktop-fs'
import { $currentCwd } from '@/store/session'

import { type DevServer, findDevServers, isServerUp } from './preview-dev-servers'

const POLL_MS = 1000
const GIVE_UP_MS = 120_000

/** A new tab, like Claude Code's: the project's dev servers, one click from running. */
export function PreviewStartPage({ onNavigate }: { onNavigate: (url: string) => void }) {
  const { t } = useI18n()
  const copy = t.preview.web
  const cwd = useStore($currentCwd)
  const [servers, setServers] = useState<DevServer[]>([])
  const [starting, setStarting] = useState<(DevServer & { terminalWasOpen: boolean }) | null>(null)

  useEffect(() => {
    let live = true
    setServers([])
    setStarting(null)

    // The terminal runs on this machine, so a remote project's servers can't be started from here.
    if (cwd && !isDesktopFsRemoteMode()) {
      void findDevServers(cwd)
        .then(found => live && setServers(found))
        .catch(() => undefined)
    }

    return () => {
      live = false
    }
  }, [cwd])

  useEffect(() => {
    if (!starting?.url) {
      return
    }

    const { terminalWasOpen, url } = starting
    const deadline = Date.now() + GIVE_UP_MS
    let timer: number | undefined
    let live = true

    const poll = async () => {
      const up = await isServerUp(url)

      if (!live) {
        return
      }

      if (up) {
        // Hand the chat back; the server keeps running in its terminal.
        setTerminalTakeover(terminalWasOpen)
        onNavigate(url)
      } else if (Date.now() < deadline) {
        timer = window.setTimeout(() => void poll(), POLL_MS)
      } else {
        setStarting(null)
      }
    }

    void poll()

    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [onNavigate, starting])

  const run = async (server: DevServer) => {
    if (server.url && (await isServerUp(server.url))) {
      onNavigate(server.url)

      return
    }

    const terminalWasOpen = $terminalTakeover.get()
    createTerminal(cwd)
    runInTerminal(server.command)

    if (server.url) {
      setStarting({ ...server, terminalWasOpen })
    }
  }

  return (
    <div className="aro-browser-start">
      <ul aria-label={copy.devServers} className="aro-browser-servers">
        {servers.map(server => {
          const busy = starting?.name === server.name

          return (
            <li key={server.name}>
              <Codicon className="opacity-70" name="server" size="0.875rem" />
              <Tip label={server.command}>
                <span className="min-w-0 flex-1 truncate">{server.name}</span>
              </Tip>
              {server.url && <span className="opacity-70">:{new URL(server.url).port || 80}</span>}
              <button
                aria-label={copy.runServer(server.name)}
                disabled={busy}
                onClick={() => void run(server)}
                type="button"
              >
                <Codicon name={busy ? 'loading' : 'play'} size="0.875rem" spinning={busy} />
              </button>
            </li>
          )
        })}
      </ul>
      <p>{copy.blankPageBody}</p>
    </div>
  )
}
