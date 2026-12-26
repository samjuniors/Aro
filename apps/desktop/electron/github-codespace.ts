// "Cloud": work on a GitHub repository in a codespace on the user's own GitHub account, with nothing copied here.
// `gh` starts the codespace and carries the SSH traffic, so everything after that is an ordinary SSH connection.

import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { platformDefaultHermesHome } from './data-paths'
import { ghEnv, runGh } from './git-review-ops'

const HOST_PREFIX = 'olyqa-cs-'
const DISPLAY_NAME = 'OLYQA'
// GitHub's default of 30 minutes stops a long task while this computer is off; every idle minute uses the user's hours.
const IDLE_MINUTES = 120
const START_TIMEOUT_MS = 10 * 60_000
const INSTALL_TIMEOUT_MS = 20 * 60_000
const POLL_MS = 5_000
/** Starts OLYQA from a login shell: only there does GitHub set its token and the user's codespace secrets, such as a model key. */
export const CODESPACE_LAUNCHER = '~/.local/bin/olyqa-codespace'
const INSTALL_URL = 'https://raw.githubusercontent.com/samjuniors/OLYQA/main/scripts/install.sh'

/** A codespace answers through `gh`, which is far slower to connect than a plain SSH host. */
export const CODESPACE_CONNECT_TIMEOUT_MS = 90_000

export const isCodespaceHost = (host: unknown): host is string =>
  typeof host === 'string' && /^olyqa-cs-[a-z0-9-]+$/i.test(host)

const configPath = (host: string) =>
  path.join(platformDefaultHermesHome(os.homedir()), 'desktop-ssh', 'codespaces', `${host}.conf`)

/** `-F` for a codespace, whose SSH settings live in OLYQA's own file instead of the user's ~/.ssh/config. */
export const codespaceSshArgs = (host: unknown): string[] => (isCodespaceHost(host) ? ['-F', configPath(host)] : [])

/** `gh`'s config for one codespace, under OLYQA's host name. */
export function codespaceSshConfig(ghConfig: string, host: string): string {
  if (!/^\s*Host\s+\S/m.test(ghConfig) || !/^\s*ProxyCommand\s+\S/m.test(ghConfig)) {
    throw new Error('GitHub did not return SSH settings for this codespace.')
  }

  // `quiet` would hide the line that says a port forward is ready, and every connection error.
  return ghConfig.replace(/^(\s*Host\s+).+$/m, `$1${host}`).replace(/^\s*LogLevel\s+quiet\s*\r?\n/im, '')
}

interface Codespace {
  display_name: null | string
  last_used_at: string
  name: string
  state: string
}

/** The renderer turns this into a GitHub sign-in that adds the codespace permission. */
export const NEEDS_CODESPACE_SCOPE = 'needs-codespace-scope'

async function api<T>(ghBin: string, args: string[]): Promise<T> {
  const result = await runGh(['api', ...args], os.homedir(), ghBin)

  if (!result.ok) {
    if (/"codespace" scope/.test(result.stderr)) {
      throw new Error(NEEDS_CODESPACE_SCOPE)
    }

    let message = ''

    try {
      message = JSON.parse(result.stdout).message
    } catch {
      // Not a GitHub answer (offline, no `gh`): stderr says why.
    }

    throw new Error(message || result.stderr.trim() || 'GitHub did not answer.')
  }

  return JSON.parse(result.stdout)
}

/** OLYQA's codespace for a repository, made on first use on the smallest machine GitHub offers for it. */
async function findOrCreate(repo: string, ghBin: string): Promise<Codespace> {
  const { codespaces } = await api<{ codespaces: Codespace[] }>(ghBin, [`repos/${repo}/codespaces?per_page=100`])

  const mine = codespaces
    .filter(c => c.display_name === DISPLAY_NAME)
    .sort((a, b) => b.last_used_at.localeCompare(a.last_used_at))[0]

  if (mine) {
    return mine
  }

  const { machines } = await api<{ machines: { cpus: number; name: string }[] }>(ghBin, [`repos/${repo}/codespaces/machines`])
  const smallest = [...machines].sort((a, b) => a.cpus - b.cpus)[0]

  if (!smallest) {
    throw new Error(`GitHub offers no codespace machine for ${repo}.`)
  }

  return api<Codespace>(ghBin, [
    '-X',
    'POST',
    `repos/${repo}/codespaces`,
    '-f',
    `machine=${smallest.name}`,
    '-f',
    `display_name=${DISPLAY_NAME}`,
    '-F',
    `idle_timeout_minutes=${IDLE_MINUTES}`,
    '-F',
    'multi_repo_permissions_opt_out=true'
  ])
}

async function waitUntilAvailable(codespace: Codespace, ghBin: string, pollMs: number) {
  const url = `user/codespaces/${codespace.name}`
  const deadline = Date.now() + START_TIMEOUT_MS
  let { state } = codespace
  let started = false

  while (state !== 'Available') {
    if (state === 'Failed' || state === 'Deleted') {
      throw new Error(`GitHub could not start the codespace (${state}).`)
    }

    if (Date.now() > deadline) {
      throw new Error('The codespace took too long to start.')
    }

    if (state === 'Shutdown' && !started) {
      started = true
      await api(ghBin, ['-X', 'POST', `${url}/start`])
    }

    await new Promise(resolve => setTimeout(resolve, pollMs))
    state = (await api<Codespace>(ghBin, [url])).state
  }
}

/** Install OLYQA once per codespace, then branch off the latest default branch; the last line printed is the task's folder. */
export function setupScript(repo: string, task: string): string {
  const dir = `/workspaces/${repo.split('/')[1]}`

  return [
    'set -e',
    'if [ ! -x "$HOME/.local/bin/olyqa" ]; then',
    '  installer=$(mktemp)',
    `  curl -fsSL ${INSTALL_URL} -o "$installer"`,
    '  bash "$installer" --non-interactive --skip-browser --skip-computer-use </dev/null',
    'fi',
    `printf '%s\\n' '#!/usr/bin/env -S bash -l' 'exec "$HOME/.local/bin/olyqa" "$@"' > ${CODESPACE_LAUNCHER}`,
    `chmod +x ${CODESPACE_LAUNCHER}`,
    `cd '${dir}'`,
    'git fetch --quiet origin || true',
    'base=$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD || git rev-parse --abbrev-ref "@{upstream}" || true)',
    // An empty repository has nothing to branch from yet.
    `if [ -z "$base" ]; then echo; echo '${dir}'; exit 0; fi`,
    'grep -qx /.worktrees/ .git/info/exclude 2>/dev/null || echo /.worktrees/ >> .git/info/exclude',
    `git worktree add --quiet --no-track -b 'olyqa/${task}' '.worktrees/${task}' "$base"`,
    `echo; echo '${dir}/.worktrees/${task}'`
  ].join('\n')
}

function runSetup(sshBin: string, ghBin: string, host: string, script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      sshBin,
      [...codespaceSshArgs(host), '-o', 'BatchMode=yes', '-o', 'ServerAliveInterval=15', '--', host, 'bash -ls'],
      // shortcut: on Windows this timeout leaves `gh` running; end the whole tree if installs ever hang.
      { env: ghEnv(ghBin), maxBuffer: 32 * 1024 * 1024, timeout: INSTALL_TIMEOUT_MS, windowsHide: true },
      (error, stdout, stderr) =>
        error ? reject(new Error(`${stderr}\n${stdout}`.trim().slice(-2000) || error.message)) : resolve(stdout)
    )

    // ssh exiting before it reads the script (bad key, no server) is reported by the callback above.
    child.stdin?.on('error', () => undefined)
    child.stdin?.end(`${script}\n`)
  })
}

export interface CodespaceTask {
  host: string
  path: string
  repoPath: string
}

/** Ready a repository's codespace for a new task: create or wake it, install OLYQA there and make the task's branch. */
export async function openCodespace(
  repo: unknown,
  ghBin: string,
  sshBin: string,
  pollMs = POLL_MS
): Promise<CodespaceTask> {
  if (typeof repo !== 'string' || !/^[\w.-]+\/(?!\.\.?$)[\w.-]+$/.test(repo)) {
    throw new Error('That is not a GitHub repository.')
  }

  const codespace = await findOrCreate(repo, ghBin)
  const host = `${HOST_PREFIX}${codespace.name}`

  if (!isCodespaceHost(host)) {
    throw new Error('GitHub returned an unexpected codespace name.')
  }

  await waitUntilAvailable(codespace, ghBin, pollMs)
  const config = await runGh(['codespace', 'ssh', '--config', '--codespace', codespace.name], os.homedir(), ghBin)

  if (!config.ok) {
    throw new Error(config.stderr.trim() || 'Could not connect to the codespace.')
  }

  await fs.promises.mkdir(path.dirname(configPath(host)), { mode: 0o700, recursive: true })
  await fs.promises.writeFile(configPath(host), codespaceSshConfig(config.stdout, host), { mode: 0o600 })

  const output = await runSetup(sshBin, ghBin, host, setupScript(repo, `task-${Date.now().toString(36)}`))
  const repoPath = `/workspaces/${repo.split('/')[1]}`

  // A login shell may print more after the script.
  const folder = output
    .split('\n')
    .map(line => line.trim())
    .filter(line => line === repoPath || line.startsWith(`${repoPath}/.worktrees/`))
    .pop()

  return { host, path: folder ?? repoPath, repoPath }
}
