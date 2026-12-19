/**
 * Upload policy for usage metrics and diagnostics bundles.
 *
 * The upload endpoints the app inherited belong to the upstream project (Nous),
 * not to OLYQA, so every path that would send data off the machine is closed in
 * this build: the consent strip/dialog are not offered, "Send diagnostics" is
 * hidden and ignored, and saving metric preferences can never turn `send` on.
 * Local counters and local logs (copy details, open logs) are unaffected.
 *
 * Flip this only after an OLYQA-owned endpoint exists and the consent and
 * diagnostics copy has been rewritten to name it.
 */
export const TELEMETRY_UPLOAD_ENABLED = false
