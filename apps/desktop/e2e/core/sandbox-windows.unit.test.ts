import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { expect, it } from 'vitest'

import { coreAppEnv, createCoreSandbox } from './harness'

it.skipIf(process.platform !== 'win32')('isolates native Windows home and app data in a real child', () => {
  const sandbox = createCoreSandbox('windows-path-contract')
  const ambient = { home: process.env.USERPROFILE, appData: process.env.APPDATA }

  try {
    const env = coreAppEnv(sandbox)

    const child = spawnSync(process.execPath, ['-e', `
      const os = require('node:os');
      console.log(JSON.stringify({home: os.homedir(), appData: process.env.APPDATA, local: process.env.LOCALAPPDATA}));
    `], { env, cwd: sandbox.root, encoding: 'utf8' })

    expect(child.status, child.stderr).toBe(0)
    const facts = JSON.parse(child.stdout) as { home: string; appData: string; local: string }

    expect(path.resolve(facts.home)).toBe(path.resolve(sandbox.home))

    for (const directory of [facts.appData, facts.local]) {
      const relative = path.relative(sandbox.home, directory)

      expect(relative).not.toMatch(/^\.\.(?:[\\/]|$)/)
      expect(path.isAbsolute(relative)).toBe(false)
      expect(fs.statSync(directory).isDirectory()).toBe(true)
    }

    const loggedOut = spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', path.join(sandbox.bin, 'gh.cmd'), 'auth', 'token'], {
      env, cwd: sandbox.root, encoding: 'utf8'
    })

    expect(loggedOut.status).toBe(1)
    expect(process.env.USERPROFILE).toBe(ambient.home)
    expect(process.env.APPDATA).toBe(ambient.appData)
  } finally {
    sandbox.cleanup()
  }
})
