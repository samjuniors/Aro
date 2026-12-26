import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, test, vi } from 'vitest'

import { cloneConfig, finishGithubLogin, managedRepo, openGithubRepo, parseLoginPrompt, startGithubLogin } from './github-workspace'

const ROOT = path.resolve(path.sep, 'home', 'me', 'olyqa-repos')
let tmp = ''

const run = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' }).trim()

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'olyqa-gh-')))
  fs.mkdirSync(path.join(tmp, 'remote', 'me', 'app.git'), { recursive: true })
  // Stand in for github.com, so the real clone, fetch and branch commands run offline.
  vi.stubEnv('GIT_CONFIG_COUNT', '1')
  vi.stubEnv('GIT_CONFIG_KEY_0', `url.${path.join(tmp, 'remote').replace(/\\/g, '/')}/.insteadOf`)
  vi.stubEnv('GIT_CONFIG_VALUE_0', 'https://github.com/')
})

afterEach(() => {
  vi.unstubAllEnvs()
  fs.rmSync(tmp, { force: true, recursive: true })
})

function seedRemote() {
  const remote = path.join(tmp, 'remote', 'me', 'app.git')
  const work = path.join(tmp, 'work')
  run(tmp, 'init', '-q', '--bare', '-b', 'main', remote)
  run(tmp, 'clone', '-q', remote, work)

  const push = (text: string) => {
    fs.writeFileSync(path.join(work, 'a.txt'), text)
    run(work, 'add', '.')
    run(work, 'commit', '-q', '-m', text)
    run(work, 'push', '-q', 'origin', 'HEAD:main')
  }

  push('one')

  return push
}

test('only OLYQA copies and plain owner/repo addresses count as managed', () => {
  const dir = path.join(ROOT, 'me', 'app')

  assert.deepEqual(managedRepo('https://github.com/me/app.git', ROOT), { dir, url: 'https://github.com/me/app.git' })
  assert.deepEqual(managedRepo(dir, ROOT), { dir, url: null })

  for (const other of [ROOT, path.join(ROOT, 'me'), path.join(dir, 'src'), path.resolve(ROOT, '..', 'code'), 'app', '', null]) {
    assert.equal(managedRepo(other, ROOT), null)
  }

  for (const bad of ['https://github.com/me', 'https://github.com/me/..%2f..', 'https://u:p@github.com/me/app', 'https://github.com/me/a/b']) {
    assert.throws(() => managedRepo(bad, ROOT))
  }
})

test('each task gets its own branch from the latest default branch, in one shared copy', async () => {
  const push = seedRemote()
  const root = path.join(tmp, 'repos')
  const url = 'https://github.com/me/app.git'

  const [first, twin] = await Promise.all([openGithubRepo(url, 'git', 'gh', root), openGithubRepo(url, 'git', 'gh', root)])
  assert.ok(first && twin)
  assert.equal(first.repoPath, path.join(root, 'me', 'app'))
  assert.notEqual(first.path, twin.path)
  assert.match(run(first.path, 'branch', '--show-current'), /^olyqa\/task-/)

  push('two')
  // Picking the copy itself later (Recent) starts from what is on GitHub now, and leaves the first task alone.
  const later = await openGithubRepo(first.repoPath, 'git', 'gh', root)
  assert.ok(later)
  assert.equal(fs.readFileSync(path.join(later.path, 'a.txt'), 'utf8'), 'two')
  assert.equal(fs.readFileSync(path.join(first.path, 'a.txt'), 'utf8'), 'one')

  assert.equal(await openGithubRepo(path.join(tmp, 'work'), 'git', 'gh', root), null)
})

test('a failed clone leaves nothing behind that looks like a repository', async () => {
  const root = path.join(tmp, 'repos')

  await assert.rejects(openGithubRepo('https://github.com/me/missing.git', 'git', 'gh', root))
  assert.deepEqual(fs.readdirSync(path.join(root, 'me')), [])
})

test('git signs in through gh, also from a path with spaces', () => {
  const config = cloneConfig('https://github.com/me/app.git', 'C:\\Program Files\\GitHub CLI\\gh.exe')

  assert.ok(config.includes("credential.https://github.com.helper=!'C:/Program Files/GitHub CLI/gh.exe' auth git-credential"))
})

test('reads the one-time code gh prints without a terminal', () => {
  assert.equal(parseLoginPrompt('! First copy your one-time code: AB12-CD34\n'), null)
  assert.deepEqual(
    parseLoginPrompt(
      '! First copy your one-time code: AB12-CD34\nOpen this URL to continue in your web browser: https://github.com/login/device\n'
    ),
    { code: 'AB12-CD34', url: 'https://github.com/login/device' }
  )
})

test.skipIf(process.platform === 'win32')('a sign-in that fails before anyone waits for it is still a failure', async () => {
  const gh = path.join(tmp, 'gh')
  fs.writeFileSync(
    gh,
    '#!/bin/sh\necho "one-time code: AB12-CD34"\necho "browser: https://github.com/login/device"\necho "token refused" >&2\nexit 1\n',
    { mode: 0o755 }
  )

  await startGithubLogin(gh)
  await new Promise(resolve => setTimeout(resolve, 300))
  await assert.rejects(finishGithubLogin(), /token refused|GitHub sign-in/)
})
