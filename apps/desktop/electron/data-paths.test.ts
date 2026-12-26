import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'

import { afterEach, test, vi } from 'vitest'

import {
  isForeignHermesHome,
  platformDefaultHermesHome,
  resolveDesktopHermesHome,
  resolveDesktopUserData
} from './data-paths'
import { controlSocketPath } from './ssh-connection'

afterEach((): void => {
  vi.unstubAllEnvs()
})

test.skipIf(process.platform === 'win32')('local SSH sockets use the suffixed default root', (): void => {
  vi.stubEnv('HERMES_DATA_DIR_SUFFIX', 'magic-test')
  const socket: string = controlSocketPath('user', 'host', 22)

  assert.equal(path.dirname(socket), path.join(platformDefaultHermesHome(os.homedir()), 'desktop-ssh'))
})

test('default data roots append the suffix literally on each platform', (): void => {
  for (const platform of ['linux', 'darwin', 'win32'] as const) {
    const paths: typeof path = platform === 'win32' ? path.win32 : path.posix
    const home: string = platform === 'win32' ? 'C:\\Users\\test' : '/home/test'
    const local: string = paths.join(home, 'AppData', 'Local')
    const userData: string = paths.join(home, 'app-data', 'Hermes')
    const base: string = platform === 'win32' ? paths.join(local, 'olyqa') : paths.join(home, '.olyqa')

    for (const suffix of ['', '-asdfasdf', 'magic-test', ' spaced ']) {
      const env: NodeJS.ProcessEnv = { LOCALAPPDATA: local, HERMES_DATA_DIR_SUFFIX: suffix }

      assert.equal(platformDefaultHermesHome(home, env, platform), base + suffix)
      assert.equal(resolveDesktopUserData(userData, env), userData + suffix)
      assert.equal(
        resolveDesktopHermesHome({ home, env, platform, directoryExists: (): boolean => false }),
        base + suffix
      )
    }
  }
})

test('explicit homes and userData retain precedence, and suffixed Windows homes never use legacy state', (): void => {
  const home: string = '/home/test'

  const env: NodeJS.ProcessEnv = {
    HERMES_DATA_DIR_SUFFIX: 'magic-test',
    HERMES_HOME: '/explicit/home',
    HERMES_DESKTOP_USER_DATA_DIR: '/explicit/electron'
  }

  assert.equal(resolveDesktopUserData('/default/electron', env), path.resolve(env.HERMES_DESKTOP_USER_DATA_DIR!))
  assert.equal(resolveDesktopHermesHome({ home, env, platform: 'linux' }), env.HERMES_HOME)
  delete env.HERMES_HOME
  assert.equal(resolveDesktopHermesHome({ home, env, platform: 'linux' }), '/explicit/electron/hermes-home')

  const windowsHome: string = 'C:\\Users\\test'
  const windowsEnv: NodeJS.ProcessEnv = { HERMES_DATA_DIR_SUFFIX: 'magic-test' }
  const expected: string = path.win32.join(windowsHome, 'AppData', 'Local', 'olyqamagic-test')

  assert.equal(
    resolveDesktopHermesHome({
      home: windowsHome,
      env: windowsEnv,
      platform: 'win32',
      directoryExists: (): boolean => true
    }),
    expected
  )
  assert.equal(
    resolveDesktopHermesHome({
      home: windowsHome,
      env: windowsEnv,
      platform: 'win32',
      readWindowsHome: (): string => 'C:\\custom'
    }),
    'C:\\custom'
  )
})

test('a separate Hermes Agent install in ~/.hermes is never adopted as the OLYQA home', (): void => {
  const windowsHome: string = 'C:\\Users\\test'
  const env: NodeJS.ProcessEnv = { LOCALAPPDATA: 'C:\\Users\\test\\AppData\\Local' }

  assert.equal(
    resolveDesktopHermesHome({
      home: windowsHome,
      env,
      platform: 'win32',
      directoryExists: (dir: string): boolean => dir.endsWith('.hermes')
    }),
    'C:\\Users\\test\\AppData\\Local\\olyqa'
  )
})

test('a home whose runtime is an upstream Hermes checkout is foreign; an OLYQA one is not', (): void => {
  const home = path.resolve('/h')
  const runtime = path.join(home, 'hermes-agent')
  const upstream = new Set([path.join(runtime, 'hermes_cli')])
  const aro = new Set([path.join(runtime, 'hermes_cli'), path.join(runtime, 'aro_cli')])

  assert.equal(
    isForeignHermesHome(home, target => upstream.has(target)),
    true
  )
  assert.equal(
    isForeignHermesHome(path.join(home, 'profiles', 'work'), target => upstream.has(target)),
    true
  )
  assert.equal(
    isForeignHermesHome(home, target => aro.has(target)),
    false
  )
  assert.equal(
    isForeignHermesHome(home, () => false),
    false
  )
  assert.equal(
    isForeignHermesHome(undefined, () => true),
    false
  )
})

test('an updated pre-1.0.0 install keeps ~/.aro until ~/.olyqa exists', (): void => {
  const home = '/home/test'
  const legacyOnly = (candidate: string): boolean => candidate === '/home/test/.aro/config.yaml'
  assert.equal(platformDefaultHermesHome(home, {}, 'linux', legacyOnly), '/home/test/.aro')

  const both = (candidate: string): boolean => legacyOnly(candidate) || candidate === '/home/test/.olyqa'
  assert.equal(platformDefaultHermesHome(home, {}, 'linux', both), '/home/test/.olyqa')
  assert.equal(
    platformDefaultHermesHome(home, {}, 'linux', (): boolean => false),
    '/home/test/.olyqa'
  )
})
