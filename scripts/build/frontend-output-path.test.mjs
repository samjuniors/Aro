import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { productOutput } from './frontend-common.mjs'

function fixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aro-product-output-'))
  try { fn(root) } finally { fs.rmSync(root, { recursive: true, force: true }) }
}

test('native target output is an explicitly allowed generated destination', () => fixture(root => {
  for (const target of ['native-deps-win32-x64', 'native-deps-win32-arm64', 'native-deps-darwin-arm64']) {
    const out = path.join(root, 'apps', 'desktop', 'build', target)
    assert.equal(productOutput(root, out, []).out, path.resolve(out))
  }
}))

test('arbitrary build paths and suffix variants are still rejected', () => fixture(root => {
  for (const target of ['native-deps-win32-x64-copy', 'native-deps-wrong-x64', 'native-deps-win32-x64/nested', 'arbitrary-files']) {
    const out = path.join(root, 'apps', 'desktop', 'build', target)
    assert.throws(() => productOutput(root, out, []), /supported generated destination/)
  }
}))

test('existing unowned native targets may not be overwritten', () => fixture(root => {
  const out = path.join(root, 'apps', 'desktop', 'build', 'native-deps-win32-x64')
  fs.mkdirSync(out, { recursive: true })
  fs.writeFileSync(path.join(out, 'keep.txt'), 'do not delete')
  assert.throws(() => productOutput(root, out, []), /not builder-owned/)
  assert.equal(fs.readFileSync(path.join(out, 'keep.txt'), 'utf8'), 'do not delete')
}))

test('generated paths cannot overlap source input trees', () => fixture(root => {
  const out = path.join(root, 'apps', 'desktop', 'build', 'native-deps-win32-x64')
  assert.throws(() => productOutput(root, out, ['apps/desktop/build']), /overlap build inputs/)
}))
