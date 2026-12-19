import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import electron from 'electron'
import { buildSync } from 'esbuild'
import { test } from 'node:test'

// A Windows UI driver for this fixture only: find the prompt owned by our
// Electron HWND, assert native masking, and never ask Windows to read key text.
const driverSource = `
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;
internal static class PromptDriver {
    private delegate bool Visitor(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] private static extern bool EnumWindows(Visitor visit, IntPtr data);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, Visitor visit, IntPtr data);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr window, uint command);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder text, int count);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr window, StringBuilder text, int count);
    [DllImport("user32.dll")] private static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern IntPtr SendMessageTimeout(IntPtr window, uint msg, IntPtr wParam, string lParam, uint flags, uint timeout, out IntPtr result);

    private static int Main(string[] args) {
        var owner = new IntPtr(unchecked((long)Convert.ToUInt64(args[0], 16)));
        var title = new StringBuilder(128);
        IntPtr form = IntPtr.Zero, field = IntPtr.Zero, button = IntPtr.Zero;
        for (int i = 0; i < 160 && (field == IntPtr.Zero || button == IntPtr.Zero); ++i) {
            EnumWindows(delegate(IntPtr window, IntPtr data) {
                if (GetWindow(window, 4) != owner) return true;
                GetWindowText(window, title, title.Capacity);
                if (title.ToString() != "OLYQA - OpenAI API key") return true;
                form = window;
                return false;
            }, IntPtr.Zero);
            if (form != IntPtr.Zero) EnumChildWindows(form, delegate(IntPtr window, IntPtr data) {
                GetClassName(window, title, title.Capacity);
                if (title.ToString().StartsWith("WindowsForms10.EDIT")) field = window;
                if (title.ToString().StartsWith("WindowsForms10.BUTTON")) {
                    GetWindowText(window, title, title.Capacity);
                    if (title.ToString() == args[1]) button = window;
                }
                return true;
            }, IntPtr.Zero);
            if (field == IntPtr.Zero || button == IntPtr.Zero) Thread.Sleep(50);
        }
        if (form == IntPtr.Zero) return 3;
        if (field == IntPtr.Zero || (GetWindowLong(field, -16) & 0x20) == 0) return 4;
        if (button == IntPtr.Zero) return 5;
        string input = Console.ReadLine();
        if (input != null) {
            IntPtr result;
            var sent = SendMessageTimeout(field, 0x000C, IntPtr.Zero, input, 2, 1000, out result);
            if (sent == IntPtr.Zero || result == IntPtr.Zero) return 6;
        }
        if (args[2] == "observe") return 0;
        var element = AutomationElement.FromHandle(button);
        ((InvokePattern)element.GetCurrentPattern(InvokePattern.Pattern)).Invoke();
        return 0;
    }
}
`

function compile(compiler, source, output, options = []) {
  execFileSync(compiler, ['/nologo', '/platform:anycpu', '/optimize+', '/warnaserror+', ...options, `/out:${output}`, source], {
    windowsHide: true, timeout: 10_000
  })
}

// Runs against a real, visible Windows desktop and may briefly take focus.
test(
  'enters and rotates keys in the native Windows prompt without crossing profiles, including cancellation',
  { skip: process.platform !== 'win32' || process.env.ARO_NATIVE_PROVIDER_PROMPT_TEST !== '1', timeout: 60_000 },
  () => {
    const root = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'aro-provider-prompt-'))

    try {
      const framework = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'Microsoft.NET')

      const compiler = ['Framework64', 'Framework']
        .map(dir => path.join(framework, dir, 'v4.0.30319', 'csc.exe')).find(fs.existsSync)

      const helper = path.join(root, 'prompt.exe')
      const driver = path.join(root, 'driver.exe')
      const driverFile = path.join(root, 'driver.cs')
      const script = path.join(root, 'exercise.cjs')

      assert.ok(compiler, 'The Windows .NET Framework compiler is unavailable.')
      fs.writeFileSync(driverFile, driverSource)
      compile(compiler, path.join(import.meta.dirname, 'native', 'provider-key-prompt-win.cs'), helper, [
        '/target:winexe', '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll'
      ])
      compile(compiler, driverFile, driver, [
        `/lib:${path.join(path.dirname(compiler), 'WPF')}`,
        '/reference:UIAutomationClient.dll', '/reference:UIAutomationTypes.dll'
      ])
      buildSync({
        stdin: {
          resolveDir: import.meta.dirname,
          contents: `
          const assert = require('node:assert/strict')
          const { execFile } = require('node:child_process')
          const { createHash, randomUUID } = require('node:crypto')
          const fs = require('node:fs')
          const path = require('node:path')
          const { app, BrowserWindow, safeStorage } = require('electron')
          const { enterWindowsOpenAIKey } = require('./provider-key-entry')
          const { openWindowsProviderKeyVault } = require('./provider-key-vault')
          const root = __dirname
          const userData = path.join(root, 'userData')
          const slot = 'OPENAI_API_KEY'
          const digest = value => createHash('sha256').update(value || '').digest('hex')
          const initial = 'fixture-native-' + randomUUID()
          const replacement = 'fixture-native-' + randomUUID()
          const rejected = 'fixture-native-' + randomUUID()
          process.on('uncaughtException', () => { console.error('unexpected fixture error'); app.exit(1) })
          app.setPath('userData', userData)
          let stage = 'startup'
          setTimeout(() => { console.error('fixture timed out: ' + stage); app.exit(1) }, 32_000).unref()
          app.on('window-all-closed', () => {})
          app.whenReady().then(async () => {
            const a = path.join(root, 'a')
            const b = path.join(root, 'b')
            fs.mkdirSync(a)
            fs.mkdirSync(b)
            const owner = new BrowserWindow({ width: 480, height: 320, show: false, title: 'OLYQA SEC-01 test' })
            await owner.loadURL('about:blank')
            owner.show()
            for (let i = 0; i < 40 && !owner.isVisible(); i++) {
              await new Promise(resolve => setTimeout(resolve, 50))
            }
            assert.ok(owner.isVisible(), 'owner must be visible')
            assert.equal(fs.realpathSync.native(a), a, 'profile A not canonical')
            assert.equal(fs.realpathSync.native(b), b, 'profile B not canonical')
            const handle = owner.getNativeWindowHandle()
            const hwnd = (handle.length === 8 ? handle.readBigUInt64LE() : BigInt(handle.readUInt32LE())).toString(16)
            const opt = { owner, canonicalProfileHome: a, helperPath: path.join(root, 'prompt.exe') }
            const vaultFor = home => openWindowsProviderKeyVault(userData, home, new Set([slot]), safeStorage)
            const drive = (button, key, action = 'click') => new Promise((resolve, reject) => {
              const driver = execFile(path.join(root, 'driver.exe'), [hwnd, button, action], {
                timeout: 10_000, windowsHide: true
              }, (error, stdout, stderr) => {
                if (error || stdout || stderr) reject(new Error('native driver failed at ' + button + ': ' + error?.code))
                else resolve()
              })
              driver.stdin.on('error', () => reject(new Error('native driver input failed')))
              driver.stdin.end(key === undefined ? '' : key + '\\n')
            })
            const complete = async (button, key, expected) => {
              const pending = enterWindowsOpenAIKey(opt)
              assert.equal(await enterWindowsOpenAIKey({ ...opt, canonicalProfileHome: b }), 'busy')
              stage = button
              await drive(button, key)
              assert.equal(await pending, expected)
            }
            const aVault = vaultFor(a)
            const bVault = vaultFor(b)
            await complete('Save key', initial, 'saved')
            assert.equal(digest(aVault.read(slot)), digest(initial))
            await complete('Cancel', rejected, 'cancelled')
            assert.equal(digest(aVault.read(slot)), digest(initial))
            await complete('Replace key', replacement, 'saved')
            assert.equal(digest(aVault.read(slot)), digest(replacement))
            const missingHelper = path.join(root, 'missing-helper.exe')
            assert.equal(await enterWindowsOpenAIKey({ ...opt, helperPath: missingHelper }), 'unavailable')
            assert.equal(digest(aVault.read(slot)), digest(replacement))
            stage = 'owner close'
            const closing = enterWindowsOpenAIKey(opt)
            await drive('Replace key', rejected, 'observe')
            owner.destroy()
            assert.equal(await closing, 'cancelled')
            assert.equal(digest(aVault.read(slot)), digest(replacement))
            assert.equal(bVault.read(slot), null)
            assert.deepEqual(fs.readdirSync(a), [])
            assert.deepEqual(fs.readdirSync(b), [])
            for (const file of fs.readdirSync(path.join(userData, 'provider-keys-v1'))) {
              const ciphertext = fs.readFileSync(path.join(userData, 'provider-keys-v1', file))
              assert.ok([initial, replacement, rejected].every(key => !ciphertext.includes(key)))
            }
            app.exit(0)
          }).catch(error => { console.error(error.message); app.exit(1) })
          `
        },
        platform: 'node',
        format: 'cjs',
        bundle: true,
        external: ['electron'],
        outfile: script
      })
      const env = { ...process.env }

      delete env.ELECTRON_RUN_AS_NODE

      const result = spawnSync(electron, [script], {
        env, timeout: 45_000, encoding: 'utf8'
      })

      assert.ifError(result.error)
      assert.equal(result.status, 0, result.stderr)
    } finally {
      const resolved = fs.realpathSync.native(root)

      if (resolved === root && path.dirname(root) === fs.realpathSync.native(os.tmpdir())) {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 })
      }
    }
  }
)
