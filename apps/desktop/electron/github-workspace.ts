// Work in a GitHub repository without choosing a folder: OLYQA keeps its own copy under
// ~/olyqa-repos/<owner>/<repo> and gives every new task its own branch and worktree there.
// Outside the OLYQA data folder on purpose: uninstalling or backing up OLYQA must not take unpushed work with it.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { ghEnv, runGh } from './git-review-ops'
import { addWorktree } from './git-worktree-ops'
import { execGit } from './no-console-git'

const CLONE_TIMEOUT_MS = 10 * 60_000
const LOGIN_TIMEOUT_MS = 15 * 60_000 // GitHub's one-time codes expire after 15 minutes.
const SEGMENT = /^[\w.-]+$/

export const githubReposRoot = () => path.join(os.homedir(), 'olyqa-repos')

export interface GithubWorkspace {
  path: string
  repoPath: string
}

/** The managed copy a URL or folder stands for; null for any other folder. */
export function managedRepo(target: unknown, root = githubReposRoot()): null | { dir: string; url: null | string } {
  const value = typeof target === 'string' ? target.trim() : ''

  if (!/^https:\/\//i.test(value)) {
    const parts = path.isAbsolute(value) ? path.relative(root, path.resolve(value)).split(path.sep) : []

    return parts.length === 2 && parts.every(isSegment) ? { dir: path.join(root, ...parts), url: null } : null
  }

  const url = new URL(value)
  const parts = url.pathname.replace(/^\//, '').replace(/\.git$/i, '').split('/')

  if (url.username || url.password || parts.length !== 2 || !parts.every(isSegment)) {
    throw new Error('That is not a GitHub repository address.')
  }

  return { dir: path.join(root, ...parts), url: `${url.origin}/${parts.join('/')}.git` }
}

const isSegment = (part: string) => SEGMENT.test(part) && part !== '.' && part !== '..'

async function git(gitBin: string, args: string[], cwd?: string, timeoutMs = 30_000): Promise<string> {
  const result = await execGit(gitBin, args, { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, timeoutMs })

  if (result.code !== 0) {
    throw new Error((result.stderr || result.stdout).trim().slice(-3000) || `git ${args[0]} failed.`)
  }

  return result.stdout.trim()
}

/** Settings for the new copy only: sign in to its host through `gh` (as `gh auth setup-git` does), for clone and every later push. */
export function cloneConfig(url: string, ghBin: string): string[] {
  const key = `credential.${new URL(url).origin}.helper`
  const gh = ghBin.replace(/\\/g, '/').replace(/'/g, `'\\''`)

  return ['-c', `${key}=`, '-c', `${key}=!'${gh}' auth git-credential`, '-c', 'core.longpaths=true']
}

/** Commits need an author. Without one in the user's git settings, use their GitHub account's private address. */
async function ensureAuthor(gitBin: string, ghBin: string, dir: string) {
  if (await git(gitBin, ['config', 'user.email'], dir).catch(() => '')) {
    return
  }

  const user = await runGh(['api', 'user', '--jq', '[.id, .login] | @tsv'], dir, ghBin)
  const [id, login] = user.stdout.trim().split('\t')

  if (user.ok && id && login) {
    await git(gitBin, ['config', 'user.name', login], dir)
    await git(gitBin, ['config', 'user.email', `${id}+${login}@users.noreply.github.com`], dir)
  }
}

const cloning = new Map<string, Promise<void>>()

async function cloneInto(dir: string, url: string, gitBin: string, ghBin: string) {
  // Clone beside the final folder and rename, so a clone cut short is never taken for a repository.
  const partial = `${dir}.partial`

  await fs.promises.rm(partial, { force: true, recursive: true })
  await fs.promises.mkdir(path.dirname(dir), { recursive: true })

  try {
    await git(gitBin, ['clone', ...cloneConfig(url, ghBin), '--', url, partial], undefined, CLONE_TIMEOUT_MS)
    await ensureAuthor(gitBin, ghBin, partial)
    await fs.promises.rename(partial, dir)
  } catch (error) {
    await fs.promises.rm(partial, { force: true, recursive: true }).catch(() => undefined)

    throw error
  }
}

/**
 * Ready a GitHub repository for a new task: download it the first time, then branch off the latest default branch.
 * `target` is a clone URL, or the folder of a copy made earlier. Null when that folder is not one of OLYQA's copies.
 */
export async function openGithubRepo(
  target: unknown,
  gitBin: string,
  ghBin: string,
  root = githubReposRoot()
): Promise<GithubWorkspace | null> {
  const repo = managedRepo(target, root)

  if (!repo || (!repo.url && !fs.existsSync(repo.dir))) {
    return null
  }

  const { dir, url } = repo

  if (url && !fs.existsSync(dir)) {
    const running = cloning.get(dir) ?? cloneInto(dir, url, gitBin, ghBin).finally(() => cloning.delete(dir))
    cloning.set(dir, running)
    await running
  }

  const base = await git(gitBin, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'], dir).catch(() => '')

  // An empty repository has nothing to branch from yet.
  if (!base || !(await git(gitBin, ['rev-parse', '--verify', '--quiet', base], dir).catch(() => ''))) {
    return { path: dir, repoPath: dir }
  }

  // shortcut: a task that is picked but never sent leaves an unused worktree; reuse clean ones if they pile up.
  const name = `task-${Date.now().toString(36)}`
  const tree = await addWorktree(dir, { base, branch: `olyqa/${name}`, name }, gitBin)

  return { path: tree.path, repoPath: dir }
}

/** `installed: false` = no GitHub CLI here; `login: null` = signed out. A failed request throws, like `githubRepos`. */
export async function githubAccount(ghBin: string): Promise<{ installed: boolean; login: null | string }> {
  const cwd = os.homedir()

  if (!(await runGh(['--version'], cwd, ghBin)).ok) {
    return { installed: false, login: null }
  }

  if (!(await runGh(['auth', 'token'], cwd, ghBin)).ok) {
    return { installed: true, login: null }
  }

  const user = await runGh(['api', 'user', '--jq', '.login'], cwd, ghBin)

  if (!user.ok) {
    throw new Error(user.stderr.trim() || 'GitHub did not answer.')
  }

  return { installed: true, login: user.stdout.trim() }
}

export interface GithubLogin {
  code: string
  url: string
}

let login: null | { done: Promise<void>; started: Promise<GithubLogin> } = null
let lastDone: Promise<void> = Promise.resolve()

/** The one-time code and page `gh` prints when it has no terminal to prompt in; null until both are out. */
export function parseLoginPrompt(output: string): GithubLogin | null {
  const code = output.match(/one-time code: ([A-Z0-9]{4}-[A-Z0-9]{4})/)?.[1]
  const url = output.match(/browser: (https:\/\/\S+)/)?.[1]

  return code && url ? { code, url } : null
}

/**
 * Start `gh`'s browser sign-in. `gh` keeps the token; OLYQA only ever sees the one-time code.
 * `cloud`: add the codespace permission to the account already signed in.
 */
export function startGithubLogin(ghBin: string, cloud = false): Promise<GithubLogin> {
  if (login) {
    return login.started
  }

  // `workflow`: without it GitHub refuses a push that touches .github/workflows.
  const args = cloud
    ? ['auth', 'refresh', '--hostname', 'github.com', '--scopes', 'codespace']
    : ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--scopes', 'workflow']

  const child = spawn(ghBin, args, {
    cwd: os.homedir(),
    env: { ...ghEnv(ghBin), NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: LOGIN_TIMEOUT_MS,
    windowsHide: true
  })

  let output = ''

  const done = new Promise<void>((resolve, reject) => {
    child.on('error', reject)
    child.on('close', code => (code === 0 ? resolve() : reject(new Error(output.trim().split('\n').pop() || 'GitHub sign-in did not finish.'))))
  })

  const started = new Promise<GithubLogin>((resolve, reject) => {
    const read = (chunk: Buffer) => {
      output += chunk.toString()
      const prompt = parseLoginPrompt(output)

      if (prompt) {
        resolve(prompt)
      }
    }

    child.stdout.on('data', read)
    child.stderr.on('data', read)
    done.then(() => reject(new Error('GitHub sign-in ended early.')), reject)
  })

  const current = { done, started }

  const clear = () => {
    if (login === current) {
      login = null
    }
  }

  login = current
  lastDone = done
  done.then(clear, clear)

  return started
}

/** The outcome of the latest sign-in, also when it ended before anyone asked: a quick failure must not read as success. */
export const finishGithubLogin = (): Promise<void> => lastDone
