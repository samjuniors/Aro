# Voice conversation-mode visibility - 2026-11-02

Baseline: 0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce, Windows x64.
Branch: codex/notion-roadmap-continuation. Earlier dirty work preserved.
Scope: mode-relevant Settings fields; separate STT automatic-provider finding remains open.
No backend/runtime, schema, dependency, persisted-key or prompt behavior changed.

## Verified premise and intent
- tools/voice_live.py:107-112 resolves chained by default; GPT-Live also accepts
  gpt_live / gptlive / live spellings with case/whitespace normalization.
- config_defaults.py:1223-1228 stores chained mode and preserved live voice/instructions.
- config-subpages.ts places voice.gpt_live.* in Voice/Conversation.
- helpers.ts:178 previously returned true for every non-TTS/STT key, so live-only
  instructions/voice appeared in Chained mode; search used the same predicate.
- ConfigSettings keeps its existing exact target/disclosed-field override, so an inactive
  field can still be opened explicitly without activating its provider or conversation mode.
- git log -1 -p -S voiceFieldVisible confirms the original shared page/search predicate
  was introduced for visibility/search parity; that shared mechanism is retained.

## Reproduction and fix
Added one invariant to existing voice-field-visible.test.ts covering live/non-live modes,
backend-supported aliases, always-visible mode/shared controls and config immutability.
Before production edit: 1 FAILED, 5 PASSED, exit 1, 2.27s.
Failure: expected live-only visibility false, received true.
Confirmed log: .cache/roadmap-live-visibility-red-confirmed.log.
An earlier PowerShell Stop preference intercepted native stderr; that wrapper attempt
was not used as the behavioral reproduction.

Small fix: extend voiceFieldVisible for voice.gpt_live.* using the same mode normalization
as the backend. Keep the existing TTS/STT predicate and explicit-link disclosure.
Corrected the comment describing STT local as a UI fallback rather than a backend fact.
No saved values are deleted/reinterpreted when fields disappear.

## Validation
From apps/desktop:
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/voice-field-visible.test.ts src/app/settings/voice-provider-fields.test.ts src/app/settings/config-settings.test.tsx src/app/settings/settings-search.test.ts src/app/settings/subpages.test.ts src/app/settings/helpers.test.ts --maxWorkers=2
PASS: 62 tests / 6 files, exit 0, 22.49s.
Existing ConfigSettings React act warnings remain in log; no assertion failure.
Log: .cache/roadmap-live-visibility-green.log.

Mandatory Python runner:
bash scripts/run_tests.sh tests/tools/test_transcription_tools.py -k provider -j 1 --file-retries 0 -p no:cacheprovider
PASS: 14 selected provider tests, exit 0, 9.3s. Other tests and non-native host cases
were not accepted by this selection. No transcription or real remote service used.
Log: .cache/roadmap-stt-provider-audit.log.

Full Desktop typecheck:
bash scripts/run-in-hermes-env npm --prefix apps/desktop run typecheck
PASS: renderer, Electron, E2E and builder JS configs; exit 0, wrapper 123.20s.
Log: .cache/roadmap-live-visibility-typecheck.log.
Targeted ESLint on helpers.ts, voice-field-visible.test.ts and voice-setting-links.spec.ts:
PASS, zero warnings, exit 0 after correcting two import/blank-line formatting findings.
Logs: .cache/roadmap-live-visibility-lint-fix.log and lint-final.log.

Fresh build:
bash scripts/run-in-hermes-env node apps/desktop/scripts/build.mjs
PASS: renderer 1m15s, total wrapper 99.19s, exit 0.
Local DIRTY stamp is expected for these uncommitted changes; not release provenance.
Log: .cache/roadmap-live-visibility-build.log.

Extended the EXISTING real Electron inactive-links journey:
node ../../node_modules/@playwright/test/cli.js test e2e/voice-setting-links.spec.ts --workers=1 --retries=0 --reporter=list --output=../../.cache/roadmap-live-e2e
PASS: 1 test, 32.6s, exit 0, retries disabled. Actual renderer/backend and temporary
profile config; only inference is a loopback fixture. No live voice session, microphone,
audio upload, paid provider or real key.
Verifies Chained hides live fields; selecting live shows them; switching back preserves
stored voice/instructions; explicit linked instructions remain editable with mode still
Chained; earlier inactive TTS/STT link, focus, persistence and page-exit contracts still pass.
Log: .cache/roadmap-live-visibility-e2e.log.
Screenshot captured: .cache/roadmap-live-e2e/voice-setting-links-inacti-780f5-thout-activating-a-provider/gpt-live-linked.png.
Capture/functional assertions are not a full visual/accessibility review.

## STT audit: open, no guessed fix
config_defaults.py:1163 deliberately omits stt.provider; unset means automatic selection.
transcription_tools.py:247-275 resolves explicit choices, otherwise local first then
available cloud providers. Settings helpers.ts still assumes local for an unset STT
provider. This is a verified source mismatch; automatic-selection UI is NOT fixed here.
The voice.toggle status path in tui_gateway/methods_voice.py:623 reports availability,
not enough provider-selection identity. Existing /api/audio/voice-config and the shared
client-direct resolver must be audited before adding any endpoint or status field.
Do not fetch provider credentials merely to label a Settings control. Keep resolution
backend/profile-owned, read-only and side-effect-free; no implicit explicit-local save.

## Gate and rollback
Local GPT-Live conditional-disclosure slice PASS. STT automatic visibility, full PR-C/M2,
independent review, cross-platform/live-audio acceptance and release remain open.
G0 CI/account/protection remains HOLD by owner deferral.
Review/rollback only the scoped helpers/test/E2E patch; preserve earlier owner changes,
all saved settings and the separate acceptance work. No commit, push, PR, merge or release.
