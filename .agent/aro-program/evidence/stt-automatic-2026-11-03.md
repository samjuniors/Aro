# Automatic STT Settings - 2026-11-03

Baseline 0c9d610b9c; codex/notion-roadmap-continuation; native Windows.
Existing dirty work preserved. Owner chose Automatic display with explicit field links;
resolved-provider status deferred. Decision: docs/adr/0023-stt-automatic-settings-display.md.

## Audit and bounded implementation
- tools/transcription_tools.py::_get_provider owns local-first/cloud selection, including
  explicit-provider handling and legacy raw-local checks. Do not duplicate it in React.
- hermes_cli/web_routers/audio.py::_run_config_scoped binds voice-config to its profile.
  tools/voice_client_config.py returns api_key for direct transports, omits resolved
  identity on relay, and bypasses selection when client_direct is disabled.
- transcription_cloud.py::_resolve_openai_audio_client_config / _has_xai_stt_credentials
  reach managed authentication; managed_tool_gateway.py::read_nous_access_token can
  refresh. A display-only call must not reuse that credential-bearing resolution path.
- config_env.py::get_schema supplies dynamic options, not runtime identity.
  methods_voice.py::_voice_toggle_status supplies availability, not provider identity.
- _config_schema_with_virtual_fields derives fields from defaults. Because stt.provider
  is intentionally absent, its override alone does not render an unset provider selector.
  Real Electron exposed this second gap; shared sectionFieldEntries now retains the
  existing STT selector without inserting a config value. Command providers still merge
  through enumOptionsFor. New status APIs/registries and backend edits were avoided.
- ConfigField labels an undefined provider Automatic. voiceFieldVisible hides nested
  STT fields without an explicit selection; existing deep-link disclosure preserves edits.
  Automatic is a display label, not a new reset action or an empty-string provider.

## Validation
- Before fix: existing visibility invariant failed (local field wrongly visible).
  The first component attempt also hit a missing jsdom scrollIntoView stub; corrected
  the fixture before relying on its result. Missing-schema case is covered without a
  synthetic provider schema in the final component test.
- Final affected Vitest command from apps/desktop: node ../../node_modules/vitest/vitest.mjs
  run --project ui src/app/settings/config-settings.test.tsx src/app/settings/voice-field-visible.test.ts
  src/app/settings/settings-search.test.ts src/app/settings/helpers.test.ts
  src/app/settings/voice-provider-fields.test.ts src/app/settings/subpages.test.ts
  src/components/ui/__tests__/no-raw-visuals.test.ts --maxWorkers=2
  PASS: 64 tests / 7 files, exit 0, 18.40s. Log .cache/stt-automatic-ui-final.log.
- Mandatory scripts/run_tests.sh, HERMES_PYTHON=.cache/stt-test-env/Scripts/python.exe:
  tests/tools/test_voice_client_config.py tests/tools/test_transcription_tools.py
  tests/hermes_cli/test_web_unknown_profile_404.py -j 2 --file-retries 0 -p no:cacheprovider
  PASS: 94 tests / 3 files, 2 POSIX skips, exit 0, 19.5s. No real provider requests.
  Log .cache/stt-automatic-backend.log. Interpreter built via pm.build_env --source .
  --out .cache/stt-test-env --group dev --group test. Old environments referenced User_S;
  default runner activation failed there; no old environment was deleted or patched.
- Full npm run typecheck PASS. Scoped ESLint --max-warnings=0 PASS after spacing fixes.
  Logs .cache/stt-automatic-typecheck.log and stt-automatic-lint-final.log.
- Translation manifest regenerated; its Vitest script tests 2 PASS. Three preexisting
  missing keys were also restored by generation. English fallback covers the new key.
- Final build: node apps/desktop/scripts/build.mjs, exit 0; renderer 36.73s.
  Log .cache/stt-automatic-build-accepted.log. Earlier attempts were invalidated by
  source edits during compilation; the final artifact passed the freshness guard.
- Real Electron: HERMES_DESKTOP_PYTHON=.cache/stt-test-env/Scripts/python.exe,
  node ../../node_modules/@playwright/test/cli.js test e2e/voice-setting-links.spec.ts
  --workers=1 --retries=0 --reporter=list --output=../../.cache/stt-automatic-e2e-final
  PASS: 1 journey, exit 0, 17.4s overall. Log .cache/stt-automatic-e2e-final.log.
  Verified Automatic label/no provider-specific controls, linked local-model editing
  without provider persistence, explicit Local selection, disabled-STT disclosure,
  GPT-Live mode switching and saved field preservation in an actual temporary backend.
  The initial default-interpreter run failed startup; the next run exposed the absent
  selector. Both failures retained in .cache/stt-automatic-e2e*.log.
  Viewed final stt-automatic.png: selector visible, layout unclipped, incumbent UI retained.

## Limits / attack review
Covered wrong local assumption, missing selector, linked edits without provider writes,
explicit selections and disabled-STT filtering. Backend routing rejects unknown profiles.
No live audio, OAuth, microphone, remote backend or complete Settings/release acceptance.
Full UI suite and full repository lint NOT RUN; scoped checks above are not those gates.
No commit/push/merge/deploy. G0 remains HOLD.
