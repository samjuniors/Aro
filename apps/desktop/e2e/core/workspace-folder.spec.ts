/**
 * Core: a new task works INSIDE the folder the user picked, like Claude Code
 * and Codex. The user starts a task with no project, the folder dialog
 * returns a git repo, and the model's real write_file and terminal tool calls
 * must land in that repo: the file is created there (relative path) and the
 * shell's working directory is the repo root. Nothing is written to HOME.
 */

import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'

import { expect, test } from '@playwright/test'

import { answerFolderDialog } from '../folder-dialog'

import {
  coreAppEnv,
  createCoreSandbox,
  launchCoreApp,
  recordWebSockets,
  send,
  waitForInteractive,
  writeProviderHome
} from './harness'
import { startScriptedProvider } from './provider'

const nonce = Math.random()
  .toString(36)
  .slice(2, 8)
  .replace(/[^a-z0-9]/g, 'x')
  .padEnd(4, 'q')

test('a new task writes files and runs commands in the chosen project folder', async () => {
  const provider = await startScriptedProvider()
  const sandbox = createCoreSandbox('workspace')
  writeProviderHome(sandbox.hermesHome, provider.url)

  // The project: a real git repo outside HOME's root, like a cloned repository.
  const project = path.join(sandbox.root, 'projects', 'todo-app')
  fs.mkdirSync(project, { recursive: true })
  fs.writeFileSync(path.join(project, 'README.md'), '# todo\n')
  const git = (...args: string[]) => execFileSync('git', args, { cwd: project, stdio: 'pipe' })
  git('init', '-q')
  git('-c', 'user.email=e2e@example.invalid', '-c', 'user.name=e2e', 'add', '.')
  git('-c', 'user.email=e2e@example.invalid', '-c', 'user.name=e2e', 'commit', '-qm', 'init')

  const { app, page } = await launchCoreApp(coreAppEnv(sandbox))
  const ws = recordWebSockets(page)

  try {
    await waitForInteractive(app, page)
    // The new task has no folder yet, so the composer asks for one: answer with the project.
    await answerFolderDialog(app, project)

    const marker = `U1-${nonce}`
    provider.script(marker, [
      {
        toolCalls: [
          { name: 'write_file', args: { path: 'hello.txt', content: `hello ${nonce}\n` } },
          { name: 'terminal', args: { command: 'git rev-parse --show-toplevel > where.txt' } }
        ]
      },
      { text: [`A1-${nonce} `, 'done'] }
    ])
    await send(page, `${marker} make hello.txt`, 'Enter', ws)

    await expect
      .poll(() => provider.completions.some(c => c.marker === marker && c.step === 1 && c.finished), {
        timeout: 180_000,
        message: 'provider finished the turn after both tool calls'
      })
      .toBe(true)

    const real = (p: string) => fs.realpathSync.native(p)

    expect(fs.readFileSync(path.join(project, 'hello.txt'), 'utf8')).toBe(`hello ${nonce}\n`)
    // git prints C:/... on Windows; realpath on both sides compares the same folder on every OS.
    expect(real(fs.readFileSync(path.join(project, 'where.txt'), 'utf8').trim())).toBe(real(project))
    // Nothing leaked into HOME (the old fallback cwd).
    expect(fs.existsSync(path.join(sandbox.home, 'hello.txt'))).toBe(false)
  } finally {
    await app.close().catch(() => undefined)
    await provider.close()
    sandbox.cleanup()
  }
})
