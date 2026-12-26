import { describe, expect, it } from 'vitest'

import { $sendDiagnostics, requestSendDiagnostics } from '@/store/send-diagnostics'

import { TELEMETRY_UPLOAD_ENABLED } from './telemetry-policy'

describe('telemetry policy', () => {
  it('keeps uploads closed in this build', () => {
    expect(TELEMETRY_UPLOAD_ENABLED).toBe(false)
  })

  it('ignores requests to open the send-diagnostics dialog', () => {
    requestSendDiagnostics('boom')

    expect($sendDiagnostics.get()).toBeNull()
  })
})
