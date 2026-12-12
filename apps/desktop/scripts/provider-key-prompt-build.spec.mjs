import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { describe, test } from 'node:test'

const require = createRequire(import.meta.url)

import {
  buildProviderKeyPrompt,
  findFrameworkCompiler,
  isPortableExecutable
} from './build-provider-key-prompt.mjs'
import beforePack from './before-pack.mjs'

function temporaryDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aro-provider-key-prompt-'))
}

function peFixture() {
  const bytes = Buffer.alloc(0x80)
  bytes.write('MZ', 0, 'ascii')
  bytes.writeUInt32LE(0x40, 0x3c)
  bytes.write('PE\0\0', 0x40, 'binary')
  return bytes
}

function compilerFixture(root, framework = 'Framework64') {
  const directory = path.join(root, 'Microsoft.NET', framework, 'v4.0.30319')
  fs.mkdirSync(directory, { recursive: true })
  for (const name of ['csc.exe', 'System.Windows.Forms.dll', 'System.Drawing.dll']) {
    fs.writeFileSync(path.join(directory, name), 'fixture')
  }
  return path.join(directory, 'csc.exe')
}

describe('Windows provider-key prompt build', () => {
  test('prefers the 64-bit framework compiler and falls back to Framework', () => {
    const root = temporaryDirectory()
    try {
      const x64 = compilerFixture(root, 'Framework64')
      compilerFixture(root, 'Framework')
      assert.equal(findFrameworkCompiler({ systemRoot: root }), x64)

      fs.rmSync(path.join(root, 'Microsoft.NET', 'Framework64'), { recursive: true, force: true })
      const x86 = path.join(root, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe')
      assert.equal(findFrameworkCompiler({ systemRoot: root }), x86)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('fails closed when no installed compiler exists', () => {
    const root = temporaryDirectory()
    try {
      assert.throws(
        () => findFrameworkCompiler({ systemRoot: root }),
        /requires the installed \.NET Framework compiler/
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('accepts only buffers with DOS and PE signatures', () => {
    assert.equal(isPortableExecutable(peFixture()), true)
    assert.equal(isPortableExecutable(Buffer.from('MZ but not a PE')), false)
    assert.equal(isPortableExecutable(Buffer.from('not executable')), false)
  })

  test('invokes csc with GUI target and required framework references, then validates output', () => {
    const root = temporaryDirectory()
    try {
      const appDir = path.join(root, 'apps', 'desktop')
      const source = path.join(appDir, 'electron', 'native', 'provider-key-prompt-win.cs')
      fs.mkdirSync(path.dirname(source), { recursive: true })
      fs.writeFileSync(source, 'class ProviderKeyPrompt {}')
      const systemRoot = path.join(root, 'windows')
      const compiler = compilerFixture(systemRoot)
      let invocation

      const output = buildProviderKeyPrompt({
        appDir,
        systemRoot,
        run: (actualCompiler, args, options) => {
          invocation = { actualCompiler, args, options }
          const outputArg = args.find(arg => arg.startsWith('/out:'))
          fs.mkdirSync(path.dirname(outputArg.slice(5)), { recursive: true })
          fs.writeFileSync(outputArg.slice(5), peFixture())
        }
      })

      assert.equal(output, path.join(appDir, 'build', 'provider-key-prompt.exe'))
      assert.equal(invocation.actualCompiler, compiler)
      assert.equal(invocation.options.cwd, appDir)
      assert.equal(invocation.options.windowsHide, true)
      assert.ok(invocation.args.includes('/target:winexe'))
      assert.ok(invocation.args.includes(`/reference:${path.join(path.dirname(compiler), 'System.Windows.Forms.dll')}`))
      assert.ok(invocation.args.includes(`/reference:${path.join(path.dirname(compiler), 'System.Drawing.dll')}`))
      assert.ok(invocation.args.includes(source))
      assert.equal(isPortableExecutable(fs.readFileSync(output)), true)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('removes invalid compiler output and fails the build', () => {
    const root = temporaryDirectory()
    try {
      const appDir = path.join(root, 'apps', 'desktop')
      const source = path.join(appDir, 'electron', 'native', 'provider-key-prompt-win.cs')
      fs.mkdirSync(path.dirname(source), { recursive: true })
      fs.writeFileSync(source, 'class ProviderKeyPrompt {}')
      const systemRoot = path.join(root, 'windows')
      compilerFixture(systemRoot)
      const output = path.join(appDir, 'build', 'provider-key-prompt.exe')

      assert.throws(() => buildProviderKeyPrompt({
        appDir,
        systemRoot,
        run: () => {
          fs.mkdirSync(path.dirname(output), { recursive: true })
          fs.writeFileSync(output, 'not a PE')
        }
      }), /not a valid PE executable/)

      assert.equal(fs.existsSync(output), false)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('removes stale output when compilation fails', () => {
    const root = temporaryDirectory()
    try {
      const appDir = path.join(root, 'apps', 'desktop')
      const source = path.join(appDir, 'electron', 'native', 'provider-key-prompt-win.cs')
      fs.mkdirSync(path.dirname(source), { recursive: true })
      fs.writeFileSync(source, 'class ProviderKeyPrompt {}')
      const systemRoot = path.join(root, 'windows')
      compilerFixture(systemRoot)
      const output = path.join(appDir, 'build', 'provider-key-prompt.exe')
      fs.mkdirSync(path.dirname(output), { recursive: true })
      fs.writeFileSync(output, peFixture())

      assert.throws(() => buildProviderKeyPrompt({
        appDir,
        systemRoot,
        run: () => { throw new Error('compiler failed') }
      }), /Could not compile the Windows provider-key prompt helper/)

      assert.equal(fs.existsSync(output), false)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('beforePack builds the helper only for Windows and requires the project directory', async () => {
    const root = temporaryDirectory()
    try {
      let calls = 0
      const buildPrompt = ({ appDir }) => {
        calls += 1
        assert.equal(appDir, root)
      }

      await beforePack({ appOutDir: '', electronPlatformName: 'linux', packager: { projectDir: root } }, { buildPrompt })
      assert.equal(calls, 0)

      await beforePack({ appOutDir: '', electronPlatformName: 'win32', packager: { projectDir: root } }, { buildPrompt })
      assert.equal(calls, 1)

      await assert.rejects(
        beforePack({ appOutDir: '', electronPlatformName: 'win32' }, { buildPrompt }),
        /did not provide an application project directory/
      )
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  test('helper is a Windows-only extra resource', () => {
    const config = require('../electron-builder.config.cjs')
    const helper = entry =>
      entry.from === 'build/provider-key-prompt.exe' && entry.to === 'provider-key-prompt.exe'

    assert.ok(config.win.extraResources.some(helper))
    assert.ok(!(config.extraResources ?? []).some(helper))
  })
})
