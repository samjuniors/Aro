# PR-C first slice: Voice provider parity

2026-10-29. Implements the first bounded PR-C item from the existing Notion execution handoff; this report does not renumber or replace the broader multi-source roadmap.

## Baseline and scope

Isolated worktree `.worktrees/pr-c-voice`, local branch `codex/pr-c-voice-parity`, based on `AroMain` commit `6bad47766472956d710a7c2b2a5c44bcbf9c723b` (merge-base verified). The owner continues to defer remote CI. No commit, push, PR or merge. Existing packages are reused through local dependency junctions; no installation or dependency changes.

The primary `codex/chatgpt-live-parity` checkout retains the owner's Codex UI. A checked production-only patch applies this fix there without copying over its unrelated edits; the new tests/E2E are also present for local validation. The isolated branch holds the reviewable source delta independently of that broader UI baseline.

## Scoped control audit

| Control family | UI and persisted owner | Backend / other surfaces | Classification and decision |
| --- | --- | --- | --- |
| Main model, fallbacks, auxiliary models, MoA | `model-settings.tsx`, `config-subpages.ts`; profile-bound config hook, model assignment and MoA APIs | Existing model/provider resolution and config remain shared with CLI/TUI/Web | KEEP. Already separated into focused subpages; no new model controller. |
| Agent limits, tool access, terminal images, delegation, output limits | Advanced subpages; curated keys in `constants.ts`, `ConfigSettings` delta autosave | Existing `agent.*`, `terminal.*`, `delegation.*`, `tool_output.*` consumers | KEEP existing Advanced placement. No defaults, safety controls or backend fields removed. |
| DeepInfra TTS/STT provider choices | `ENUM_OPTIONS` omitted both choices even though stored selections remained round-trippable | `tools/tts_tool.py`, `tools/transcription_common.py`, `tools/transcription_tools.py` and `transcription_cloud.py` already implement them | ADAPT existing UI choices. Add the supported engines; keep explicit selection and credential gates. |
| `stt.deepinfra.model` | Missing from curated Voice keys; defaults already contain the setting | `config_defaults.py`; `_builtin_model_name` reads the selected provider block, `_transcribe_deepinfra` resolves its credentials/model | ADAPT UI reachability; KEEP persistence and runtime. Empty model retains existing live-catalog resolution. |
| Other provider model/voice fields | `voiceFieldVisible` filters by selected provider; existing values remain in config | Same config keys consumed by runtime, CLI/TUI and Capabilities' shared `VoiceProviderFields` | KEEP visibility and data. No inactive provider block is deleted. |
| Command-type voice providers | `enumOptionsFor` merges configured command providers; built-in names cannot be shadowed | Existing registry/dispatch contracts | KEEP. Tests compare built-in choices with/without shadowing blocks instead of assuming DeepInfra stays absent. |

Original intent was checked with `git log -p -S 'tts.deepinfra.model'`: commit `a1813c1ef4d3d27fc80742a9fcff518e3cd8b3ab` explicitly made DeepInfra model/voice fields configurable from the GUI. The fix extends that path rather than replacing the backend or reviving a rejected runtime.

## Implementation and preservation

`constants.ts` adds DeepInfra to both provider selectors, adds the existing STT model key to Voice, and supplies its English label. Eight translated field labels complete all nine bundled locales. Existing subpage prefix routing sends the new key to Speech to text, and the shared provider-field renderer derives it automatically. No API, schema, default, secret value, telemetry, license or migration changes.

`ConfigSettings` still reads through the selected profile and writes only its configuration delta. The component regression proves that editing the new model saves only `stt.deepinfra.model` to `voice-owner`; local STT, TTS and agent settings are retained. The provider contract covers both domains, visibility and localized label availability. Existing command-provider tests retain anti-shadowing checks while allowing the legitimate built-in choice.

Changed files in the isolated branch: `settings/constants.ts`, `config-settings.test.tsx`, `voice-provider-fields.test.ts`, `helpers.test.ts`; eight non-English locale catalogs; `e2e/voice-provider-parity.spec.ts`; this report and the research index. No new production module.

## Actual local verification

Commands from isolated `apps/desktop` unless noted:

```text
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/helpers.test.ts src/app/settings/config-settings.test.tsx src/app/settings/voice-provider-fields.test.ts src/app/settings/voice-field-visible.test.ts src/app/settings/model-settings.test.tsx src/app/settings/subpages.test.ts src/app/settings/settings-search.test.ts src/app/settings/config-field-voice-locale.test.tsx --maxWorkers=2
npm run typecheck
node ../../node_modules/eslint/bin/eslint.js src/app/settings/constants.ts src/app/settings/voice-provider-fields.test.ts src/app/settings/config-settings.test.tsx src/app/settings/helpers.test.ts
# Isolated repository root, PM-built HERMES_PYTHON and two workers:
bash scripts/run_tests.sh tests/tools/test_tts_deepinfra.py tests/tools/test_transcription_deepinfra.py
# Current Codex checkout, apps/desktop:
npm run build
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/config-settings.test.tsx src/app/settings/voice-provider-fields.test.ts src/app/settings/helpers.test.ts --maxWorkers=2
node ../../node_modules/@playwright/test/cli.js test e2e/voice-provider-parity.spec.ts --workers=1 --retries=0 --reporter=list --output=../../.cache/pr-c-e2e
```

- Regression proven **red** on untouched AroMain source: one failing assertion for missing DeepInfra, three existing tests passed. Initial worktree dependency resolution was corrected before that red run.
- Isolated branch: **94 frontend tests / 8 files PASS**, 20.28s; **5 backend tests / 2 files PASS**, 9.0s through the mandatory runner. Backend tests exercise existing credential denial and dispatch behavior without live services.
- Isolated full renderer/Electron/E2E typecheck **PASS**; focused lint and `git diff --check` **PASS**. A missing Testing Library test import was corrected during development.
- Current Codex tree: production build **PASS**; **46 frontend tests / 3 files PASS**, 9.82s, including prior backup-name coverage.
- Disposable real Electron/backend with loopback model fixture: **1 E2E PASS**, 22.4s, retries disabled. It selects each newly offered engine, verifies conditional field visibility and model editing, switches back, and asserts inactive models/voices and the main model remain unchanged on disk. No transcription, synthesis, real key or paid inference is performed.
- Reviewed screenshot: `.cache/pr-c-e2e/voice-provider-parity-supp-9a0b8-erve-inactive-configuration/deepinfra-speech.png`. Logs: `.cache/pr-c-{red,tests,backend,typecheck,lint,codex-build,codex-tests,e2e}.log`.

## Remaining gates and rollback

This is provider parity, not completion of all PR-C disclosure work or the exhaustive Settings audit. Follow-ups from the read-only audit: inactive-provider search hits can target hidden rows; STT's unset provider is an autodetect ladder while the current visibility helper assumes local; GPT-Live-specific conversation fields need a mode-aware audit. `local_command` remains a configured-command path, not a newly exposed bare choice. None is removed or reinterpreted here.

No live audio, remote voice-provider account, cross-platform packaging or complete Settings capability matrix was tested. Existing profile ownership evidence from PR-B remains in report 34; no new backend scoping was introduced. Protection/CI and publication stay HOLD.

Rollback only this branch's constants/labels and associated tests/E2E/docs, or reverse its scoped production patch in the owner tree after checking applicability. Preserve other settings, saved config and owner UI; never reset the primary checkout. Next local gate: review this small isolated diff, then address inactive-provider deep-link disclosure with explicit data-preservation tests.

## Continuation: inactive-provider search links

The next PR-C fix remains on isolated `codex/pr-c-voice-parity` and is applied to the current Codex checkout through a checked source patch. `ConfigSettings` previously filtered out inactive provider rows before its existing `?field=` focus/consume effect could find them. Both inactive TTS and disabled STT links were reproduced as failing component regressions.

The visibility filter now admits the exact requested field alongside normally visible fields. Once the existing focus handler finds that row, a page-local string retains it after the one-shot URL marker is consumed. Leaving the section/subpage clears that disclosure. This is **SIMPLIFY reachability / KEEP provider behavior**: no activation, enabling transcription, configuration write on open, new API, persistent preference, or access to fields outside the existing curated/schema-backed page. Existing profile-keyed remount and scoped delta autosave remain in place.

Additional files: `settings/config-settings.tsx`, two parameterized cases in its existing component test, and `e2e/voice-setting-links.spec.ts`. No new dependency, translation, backend or migration. The earlier Voice provider parity slice is locally reviewed; these checks do not complete all PR-C or M2 work.

Actual results:

```text
# Isolated apps/desktop:
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/config-settings.test.tsx -t 'reveals a linked' --maxWorkers=2
# Before fix: 2 failed, 3 skipped. After fix, full affected suites:
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/config-settings.test.tsx src/app/settings/helpers.test.ts src/app/settings/voice-field-visible.test.ts src/app/settings/voice-provider-fields.test.ts src/app/settings/subpages.test.ts src/app/settings/settings-search.test.ts --maxWorkers=2
npm run typecheck
node ../../node_modules/eslint/bin/eslint.js src/app/settings/config-settings.tsx src/app/settings/config-settings.test.tsx
# Current Codex apps/desktop:
npm run build
node ../../node_modules/@playwright/test/cli.js test e2e/voice-setting-links.spec.ts --workers=1 --retries=0 --reporter=list --output=../../.cache/voice-links-e2e
```

**60 frontend tests / 6 files PASS**, 10.45s; full isolated renderer/Electron/E2E typecheck, focused lint and scoped whitespace checks PASS. Current Codex production build PASS. Real disposable Electron/backend link test **1 PASS**, 13.9s, retries disabled: exact field focus, URL-marker consumption, no write on opening, edit persistence, untouched engine/disabled-STT state, unrelated inactive fields still hidden, and normal filtering restored after page exit. No live audio, provider key or inference. Backend tests were not repeated for this renderer-only continuation; their prior run is recorded above.

Logs: `.cache/voice-links-{red,tests,typecheck,lint,build,e2e}.log`. Both screenshots in `.cache/voice-links-e2e/voice-setting-links-inacti-780f5-thout-activating-a-provider/` (`tts-linked.png`, `stt-linked.png`) were inspected. The real UI test opens the same field URLs used by search results; the command-palette entry interaction itself was not exercised. Search serialization/subpage routing is covered by the existing unit suites.

Rollback only the new disclosure state/filter and associated regression cases/E2E; leave the prior provider parity fix and owner UI intact. Still no commit/push/PR/merge, removal, or G0/G2/release claim. Next bounded audit: GPT-Live conversation controls and STT autodetect visibility, preserving explicit search disclosure and existing persisted values.

## 2026-11-02 mode-aware conversation Settings
Reproduced live-only controls appearing under Chained mode: one visibility invariant
failed on unchanged production helper (5 previous tests passed). Extended the existing
shared page/search predicate to honor backend-compatible live-mode aliases. Existing
explicit field links still disclose a single inactive field; switching modes preserves
saved live settings. No backend/default/schema/key or voice-engine change.
Current-source validation: 62 UI tests, 14 selected STT provider checks, complete Desktop
typecheck, targeted zero-warning lint and fresh build PASS; extended existing real
Electron inactive-link/mode-switch journey PASS (32.6s, retries0). No live voice session.
Evidence: ../../.agent/aro-program/evidence/voice-mode-2026-11-02.md.
STT unset-provider UI fallback remains OPEN. Backend deliberately leaves provider unset
for local-first/cloud autodetect; UI must not turn that into a persisted local choice.
Next audit existing /api/audio/voice-config/client-direct resolvers and profile scoping
before adding any non-secret resolved-provider status. No release or full PR-C claim.

## 2026-11-03 automatic STT presentation
Verified: audio.py scopes voice-config through _run_config_scoped; voice_client_config.py
returns credentials for direct providers, relay-only reasons for host-only/disabled
paths, and skips resolution entirely when client_direct is off. It cannot provide a
complete display-only provider identity. The shared transcription resolver probes
credentials; managed OpenAI/xAI paths can resolve/refresh authentication. Config schema
discovery supplies provider options, not resolved identity; voice.toggle supplies
availability, not provider identity. No existing contract meets display-only needs.

Owner chose Automatic display and deferred resolved status (ADR 0023). Unset STT no
longer implies local in the shared Settings/search predicate. Explicit field links
still disclose saved inactive models, and editing them leaves provider unset. Existing
explicit selections remain editable. Automatic is a label, not an empty-string reset.
No backend, credentials, defaults or persistence contract changed.
Evidence: ../../.agent/aro-program/evidence/stt-automatic-2026-11-03.md.
