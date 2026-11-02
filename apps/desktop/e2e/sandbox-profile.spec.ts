import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { buildAppEnv, createSandbox } from './fixtures'
import { expect, test } from './test'

test('Windows child home and app data remain inside the disposable profile', () => {
  test.skip(process.platform !== 'win32', 'Exercises native Windows home resolution')
  const sandbox = createSandbox('windows-profile-contract')
  const before = { home: process.env.USERPROFILE, appData: process.env.APPDATA }

  try {
    const env = buildAppEnv(sandbox)

    const child = spawnSync(process.execPath, ['-e', `
      console.log(JSON.stringify({home: require('node:os').homedir(), appData: process.env.APPDATA, local: process.env.LOCALAPPDATA}));
    `], { env, cwd: sandbox.root, encoding: 'utf8' })

    expect(child.status, child.stderr).toBe(0)
    const facts = JSON.parse(child.stdout) as { home: string; appData: string; local: string }

    expect(path.resolve(facts.home)).toBe(path.resolve(sandbox.root))

    for (const directory of [facts.appData, facts.local]) {
      const relative = path.relative(sandbox.root, directory)

      expect(relative).not.toMatch(/^\.\.(?:[\\/]|$)/)
      expect(path.isAbsolute(relative)).toBe(false)
      expect(fs.statSync(directory).isDirectory()).toBe(true)
    }

    expect(process.env.USERPROFILE).toBe(before.home)
    expect(process.env.APPDATA).toBe(before.appData)
  } finally {
    sandbox.cleanup()
  }
})
