import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, test, vi } from 'vitest'

import { codespaceSshArgs, codespaceSshConfig, isCodespaceHost, openCodespace, setupScript } from './github-codespace'
import { buildExecArgs } from './ssh-connection'

const GH_CONFIG = `Host cs.fuzzy-space-1.main
\tUser codespace
\tProxyCommand "/opt/my gh" cs ssh -c fuzzy-space-1 --stdio -- -i "/home/me/.ssh/codespaces.auto"
\tUserKnownHostsFile=/dev/null
\tStrictHostKeyChecking no
\tLogLevel quiet
\tControlMaster auto
\tIdentityFile "/home/me/.ssh/codespaces.auto"
`

let tmp = ''

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'olyqa-cs-')))
  vi.stubEnv('HOME', tmp)
  vi.stubEnv('FAKE', tmp)
})

afterEach(() => {
  vi.unstubAllEnvs()
  fs.rmSync(tmp, { force: true, recursive: true })
})

const script = (name: string, body: string) => {
  const file = path.join(tmp, name)
  fs.writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 })

  return file
}

test('only a codespace host brings its own SSH config file', () => {
  assert.deepEqual(codespaceSshArgs('example.com'), [])
  assert.equal(isCodespaceHost('olyqa-cs-../../x'), false)

  const args = buildExecArgs({ controlPath: '', host: 'olyqa-cs-fuzzy-space-1', port: 22 }, 'true')
  assert.match(args[args.indexOf('-F') + 1], /olyqa-cs-fuzzy-space-1\.conf$/)
  assert.ok(args.indexOf('-F') < args.indexOf('--'))
})

test('the config takes our host name and keeps ssh messages readable', () => {
  const config = codespaceSshConfig(GH_CONFIG, 'olyqa-cs-fuzzy-space-1')

  assert.match(config, /^Host olyqa-cs-fuzzy-space-1$/m)
  assert.doesNotMatch(config, /LogLevel/)
  assert.match(config, /ProxyCommand "\/opt\/my gh" cs ssh/)
  assert.throws(() => codespaceSshConfig('', 'olyqa-cs-x'))
})

test.skipIf(process.platform === 'win32')('wakes the codespace it made before instead of paying for a second one', async () => {
  const gh = script(
    'gh',
    `echo "$*" >> "$FAKE/calls"
case "$*" in
  *"/start"*) touch "$FAKE/started"; echo '{}' ;;
  *"user/codespaces/fuzzy-space-1"*) [ -e "$FAKE/started" ] && echo '{"state":"Available"}' || echo '{"state":"Shutdown"}' ;;
  *"repos/me/app/codespaces?"*) echo '{"codespaces":[{"name":"other","display_name":"mine","state":"Available","last_used_at":"2"},{"name":"fuzzy-space-1","display_name":"OLYQA","state":"Shutdown","last_used_at":"1"}]}' ;;
  *"--config"*) cat "$FAKE/config" ;;
  *) exit 1 ;;
esac`
  )

  fs.writeFileSync(path.join(tmp, 'config'), GH_CONFIG)
  const ssh = script('ssh', 'cat > "$FAKE/script"; echo installing; echo; echo /workspaces/app/.worktrees/task-1; echo bye')
  const task = await openCodespace('me/app', gh, ssh, 1)

  assert.deepEqual(task, {
    host: 'olyqa-cs-fuzzy-space-1',
    path: '/workspaces/app/.worktrees/task-1',
    repoPath: '/workspaces/app'
  })
  const calls = fs.readFileSync(path.join(tmp, 'calls'), 'utf8')
  assert.equal(calls.match(/\/start/g)?.length, 1)
  assert.doesNotMatch(calls, /machine/)
})

test.skipIf(process.platform === 'win32')('creates one on the smallest machine, and asks for the missing permission by name', async () => {
  const gh = script(
    'gh',
    `echo "$*" >> "$FAKE/calls"
case "$*" in
  *"-X POST repos/me/app/codespaces"*) echo '{"message":"stop here"}'; exit 1 ;;
  *"/machines"*) echo '{"machines":[{"name":"big","cpus":8},{"name":"small","cpus":2}]}' ;;
  *) echo '{"codespaces":[]}' ;;
esac`
  )

  await assert.rejects(openCodespace('me/app', gh, 'ssh', 1), /stop here/)
  assert.match(fs.readFileSync(path.join(tmp, 'calls'), 'utf8'), /machine=small/)

  const unscoped = script('gh2', `echo 'This API operation needs the "codespace" scope.' >&2; exit 1`)
  await assert.rejects(openCodespace('me/app', unscoped, 'ssh', 1), /needs-codespace-scope/)
  await assert.rejects(openCodespace("me/a'b", unscoped, 'ssh', 1), /not a GitHub repository/)
})

test.skipIf(process.platform === 'win32')('the task gets its own branch from the latest default branch', () => {
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' }).trim()

  fs.mkdirSync(path.join(tmp, '.local/bin'), { recursive: true })
  script('.local/bin/olyqa', 'exit 0')
  git(tmp, 'init', '-q', '--bare', '-b', 'main', 'remote.git')
  git(tmp, 'clone', '-q', 'remote.git', 'work')
  git(path.join(tmp, 'work'), 'commit', '-q', '--allow-empty', '-m', 'one')
  git(path.join(tmp, 'work'), 'push', '-q', 'origin', 'HEAD:main')
  git(tmp, 'clone', '-q', 'remote.git', 'spaces/app')
  git(path.join(tmp, 'work'), 'commit', '-q', '--allow-empty', '-m', 'two')
  git(path.join(tmp, 'work'), 'push', '-q', 'origin', 'HEAD:main')

  const setup = setupScript('me/app', 'task-1').replaceAll('/workspaces', path.join(tmp, 'spaces'))
  const dir = execFileSync('bash', ['-s'], { encoding: 'utf8', input: setup }).trim()

  assert.equal(dir, path.join(tmp, 'spaces/app/.worktrees/task-1'))
  // GitHub sets the user's secrets in login shells only, so OLYQA must start from one.
  fs.writeFileSync(path.join(tmp, '.bash_profile'), 'export MODEL_KEY=secret\n')
  script('.local/bin/olyqa', 'echo "$MODEL_KEY $*"')
  assert.equal(execFileSync(path.join(tmp, '.local/bin/olyqa-codespace'), ['serve', 'a b'], { encoding: 'utf8' }).trim(), 'secret serve a b')
  assert.equal(git(dir, 'branch', '--show-current'), 'olyqa/task-1')
  assert.equal(git(dir, 'log', '-1', '--format=%s'), 'two')
  assert.equal(git(path.join(tmp, 'spaces/app'), 'status', '--porcelain'), '')
})
