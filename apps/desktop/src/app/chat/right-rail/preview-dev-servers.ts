import { readDesktopDir, readDesktopFileText } from '@/lib/desktop-fs'

export interface DevServer {
  command: string
  name: string
  /** Null when the config names no port; the terminal prints the address instead. */
  url: null | string
}

const DEV_SCRIPTS = ['dev', 'start', 'serve', 'preview']
const LOCKFILES = { 'bun.lock': 'bun', 'bun.lockb': 'bun', 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn' }

const quoteArg = (arg: string) => (/\s/.test(arg) ? `"${arg}"` : arg)

/** A repo file must not be able to press Enter for the user with a line break inside a command. */
// eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
const isOneLine = (command: string) => !/[\u0000-\u001f\u007f]/.test(command)

const portUrl = (port: unknown) => {
  const value = Number(port)

  return Number.isInteger(value) && value > 0 && value < 65_536 ? `http://localhost:${value}` : null
}

/** `.claude/launch.json`, the list Claude Code's own browser runs from. */
export function launchConfigServers(text: string): DevServer[] {
  const configurations: unknown = JSON.parse(text)?.configurations

  if (!Array.isArray(configurations)) {
    return []
  }

  return configurations.flatMap(config => {
    if (!config || typeof config.name !== 'string' || typeof config.runtimeExecutable !== 'string') {
      return []
    }

    const args = Array.isArray(config.runtimeArgs) ? config.runtimeArgs.map(String) : []
    const command = [config.runtimeExecutable, ...args].map(quoteArg).join(' ')

    return isOneLine(command) ? [{ command, name: config.name, url: portUrl(config.port) }] : []
  })
}

export function packageScriptServers(text: string, runner: string): DevServer[] {
  const scripts: unknown = JSON.parse(text)?.scripts

  if (!scripts || typeof scripts !== 'object') {
    return []
  }

  return DEV_SCRIPTS.flatMap(name => {
    const script = (scripts as Record<string, unknown>)[name]

    if (typeof script !== 'string') {
      return []
    }

    return [
      { command: `${runner} run ${name}`, name, url: portUrl(/(?:--port|-p)[= ](\d+)/.exec(script)?.[1]) }
    ]
  })
}

/** The project's dev servers: its launch file when it has one, else its package.json scripts. */
export async function findDevServers(cwd: string): Promise<DevServer[]> {
  const read = async (path: string, parse: (text: string) => DevServer[]) => {
    try {
      return parse((await readDesktopFileText(`${cwd}/${path}`)).text)
    } catch {
      // Missing or half-written config: there is nothing to list.
      return []
    }
  }

  const configured = await read('.claude/launch.json', launchConfigServers)

  if (configured.length) {
    return configured
  }

  const { entries } = await readDesktopDir(cwd)
  const runner = Object.entries(LOCKFILES).find(([file]) => entries.some(entry => entry.name === file))?.[1] ?? 'npm'

  return read('package.json', text => packageScriptServers(text, runner))
}

export async function isServerUp(url: string): Promise<boolean> {
  try {
    await fetch(url, { mode: 'no-cors', signal: AbortSignal.timeout(1500) })

    return true
  } catch {
    return false
  }
}
