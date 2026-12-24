// Pick the image off an async clipboard read (Electron 44+) and return PNG
// bytes. PNG is taken as is; any other image type (JPEG, BMP, ...) goes
// through toPng, as the old synchronous readImage() did. Returns null when the
// clipboard holds no image or the conversion yields nothing.

// Electron's ClipboardItem; getType resolves to a Blob for image types.
type ClipboardItemLike = {
  readonly types: readonly string[]
  getType(type: string): Promise<unknown>
}

async function readClipboardImagePng(
  items: readonly ClipboardItemLike[],
  toPng: (bytes: Buffer) => Buffer | null
): Promise<Buffer | null> {
  for (const wanted of ['image/png', 'image/']) {
    for (const item of items) {
      const type = item.types.find(t => (wanted === 'image/png' ? t === wanted : t.startsWith(wanted)))

      if (!type) {
        continue
      }

      const data = await item.getType(type)

      if (!(data instanceof Blob)) {
        continue
      }

      const bytes = Buffer.from(await data.arrayBuffer())
      const png = type === 'image/png' ? bytes : toPng(bytes)

      if (png && png.length > 0) {
        return png
      }
    }
  }

  return null
}

export { readClipboardImagePng }
