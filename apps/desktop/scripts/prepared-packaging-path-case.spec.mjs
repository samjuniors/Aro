import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { publishPackagingInputs, readPackagingInputs } from './prepared-packaging.mjs'

function lowerDriveLetter(value) {
  return value.replace(/^([A-Z]):/, (_, drive) => `${drive.toLowerCase()}:`)
}

test('prepared Windows packaging inputs accept drive-letter case differences', {
  skip: process.platform !== 'win32'
}, async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-packaging-path-case-'))
  try {
    const out = path.join(temp, 'out')
    fs.mkdirSync(out, { recursive: true })

    const electron = path.join(out, 'electron.zip')
    fs.writeFileSync(electron, 'electron fixture')

    const sevenZip = path.join(out, 'sevenZip')
    const icons = path.join(out, 'icons')
    const winCodeSign = path.join(out, 'winCodeSign')
    const dotnetRoot = path.join(out, 'dotnet')
    for (const directory of [sevenZip, icons, winCodeSign, dotnetRoot]) {
      fs.mkdirSync(directory, { recursive: true })
      fs.writeFileSync(path.join(directory, 'fixture.txt'), 'fixture')
    }

    const x64 = path.join(winCodeSign, 'x64')
    fs.mkdirSync(x64, { recursive: true })
    const makeappx = path.join(x64, 'makeappx.exe')
    const signtool = path.join(x64, 'signtool.exe')
    const dlib = path.join(x64, 'Azure.CodeSigning.Dlib.dll')
    const dotnet = path.join(dotnetRoot, 'dotnet.exe')
    for (const file of [makeappx, signtool, dlib, dotnet]) fs.writeFileSync(file, 'fixture')

    const source = path.resolve(import.meta.dirname, '../../..')
    const target = 'win32-x64'
    const formats = ['dir']
    const manifest = await publishPackagingInputs({
      source,
      out,
      target,
      formats,
      electron,
      toolsets: { sevenZip, icons, winCodeSign },
      windows: { makeappx, signtool, dlib, dotnetRoot }
    })

    const record = JSON.parse(fs.readFileSync(manifest, 'utf8'))
    record.source = lowerDriveLetter(record.source)
    record.out = lowerDriveLetter(record.out)
    record.electron = lowerDriveLetter(record.electron)
    for (const key of Object.keys(record.toolsets)) {
      record.toolsets[key] = lowerDriveLetter(record.toolsets[key])
    }
    for (const key of ['makeappx', 'signtool', 'dlib', 'dotnetRoot']) {
      record.windows[key] = lowerDriveLetter(record.windows[key])
    }
    for (const file of record.files) file.path = lowerDriveLetter(file.path)
    fs.writeFileSync(manifest, JSON.stringify(record, null, 2) + '\n')

    const relativeManifest = path.relative(process.cwd(), manifest)
    const admitted = readPackagingInputs(relativeManifest, source, target)
    assert.equal(admitted.target, target)
    assert.equal(admitted.out.toLowerCase(), out.toLowerCase())
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
})
