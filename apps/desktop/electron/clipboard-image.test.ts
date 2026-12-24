import assert from 'node:assert/strict'

import { test } from 'vitest'

import { readClipboardImagePng } from './clipboard-image'

const item = (type: string, bytes: Buffer) => ({
  types: [type],
  getType: async (t: string) => {
    assert.equal(t, type)

    return { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
  }
})

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 9, 9])
const CONVERTED = Buffer.from([0x89, 0x50, 0x4e, 0x47, 7])

test('takes a PNG item as is, ahead of other image types', async () => {
  const png = await readClipboardImagePng([item('image/jpeg', JPEG), item('image/png', PNG)], () => {
    throw new Error('should not convert')
  })
  assert.ok(png?.equals(PNG))
})

test('converts a JPEG-only clipboard to PNG', async () => {
  const seen: Buffer[] = []
  const png = await readClipboardImagePng([item('image/jpeg', JPEG)], bytes => {
    seen.push(bytes)

    return CONVERTED
  })
  assert.ok(seen[0]?.equals(JPEG))
  assert.ok(png?.equals(CONVERTED))
})

test('returns null with no image, or when conversion yields nothing', async () => {
  assert.equal(await readClipboardImagePng([item('text/plain', Buffer.from('hi'))], () => CONVERTED), null)
  assert.equal(await readClipboardImagePng([item('image/bmp', JPEG)], () => Buffer.alloc(0)), null)
})
