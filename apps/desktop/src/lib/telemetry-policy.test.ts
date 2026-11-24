import { describe, expect, it, vi } from 'vitest'

import { $sendDiagnostics, requestSendDiagnostics } from '@/store/send-diagnostics'
import { saveSharedMetricsConsent, sharedMetricsOfferPending } from '@/store/shared-metrics'

import { TELEMETRY_UPLOAD_ENABLED } from './telemetry-policy'

describe('telemetry policy', () => {
  it('keeps uploads closed in this build', () => {
    expect(TELEMETRY_UPLOAD_ENABLED).toBe(false)
  })

  it('never offers the consent prompt, even for an undecided profile', () => {
    expect(sharedMetricsOfferPending({ decided: false } as never)).toBe(false)
  })

  it('never lets a save turn sending on', async () => {
    const request = vi.fn().mockResolvedValue({ decided: true })

    await saveSharedMetricsConsent(request, { enabled: true, send: true })

    expect(request).toHaveBeenCalledWith('shared_metrics.set', expect.objectContaining({ enabled: true, send: false }))
  })

  it('ignores requests to open the send-diagnostics dialog', () => {
    requestSendDiagnostics('boom')

    expect($sendDiagnostics.get()).toBeNull()
  })
})
