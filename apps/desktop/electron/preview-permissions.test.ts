import { describe, expect, it } from 'vitest'

import { allowsPreviewPermission } from './preview-permissions'

describe('allowsPreviewPermission', () => {
  it('keeps websites off the camera, location and clipboard while the local project keeps them', () => {
    for (const permission of ['media', 'geolocation', 'notifications', 'clipboard-read']) {
      expect(allowsPreviewPermission(permission, 'https://example.com/')).toBe(false)
      expect(allowsPreviewPermission(permission, 'https://localhost.example.com/')).toBe(false)
      expect(allowsPreviewPermission(permission, '')).toBe(false)
      expect(allowsPreviewPermission(permission, 'http://localhost:5173/')).toBe(true)
    }

    expect(allowsPreviewPermission('fullscreen', 'https://example.com/')).toBe(true)
  })
})
