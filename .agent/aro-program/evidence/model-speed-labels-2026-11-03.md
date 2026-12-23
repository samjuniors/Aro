# Model bounded-speed labels - 2026-11-03

Owner approved research37 recommendation with continue. Native Windows, baseline
0c9d610b9c, codex/notion-roadmap-continuation. Earlier dirty work preserved.

## Implementation
ModelSettings normalizes the saved tier for display. auto shows Automatic - each
turn; cold shows First turn only. Both use read-only text and an existing Link/Button
to Advanced/Runtime agent.service_tier. Existing fast capability gating, static-mode
switch, sparse config writes, aliases, window and backend policy stay unchanged.
Three translated strings use English fallback; generated key manifest updated.
No new endpoint, dependency, env var, core tool or prompt behavior.

## Validation
- Before production edit, two approved label/link cases failed:2failed34skipped,
  exit1,30.41s. .cache/model-speed-label-red.log.
- Final affected UI suites: node ../../node_modules/vitest/vitest.mjs run --project ui
  src/app/settings/model-settings.test.tsx src/app/settings/config-settings.test.tsx
  src/app/settings/settings-search.test.ts src/app/settings/subpages.test.ts
  src/components/ui/__tests__/no-raw-visuals.test.ts --maxWorkers=2
  PASS52 tests/5files,exit0,18.16s. .cache/model-speed-label-green.log.
  Cases cover whitespace/case, both policies, scope-aware reads, no write on link,
  existing static sparse writes, capability filtering and Settings/search contracts.
  Corrected the existing config-read mock to forward its profile argument.
- Translation manifest tests: Vitest scripts/i18n-keys.test.mjs,2PASS,exit0.
  Log .cache/model-speed-label-i18n.log.
- Complete npm run typecheck: PASS,exit0. Scoped ESLint --max-warnings=0: PASS,exit0.
  E2E-specific tsc also passed after removing a shared-source import outside its project.
  Log .cache/model-speed-label-typecheck-final.log. No tsconfig widened.
- Real Electron: HERMES_DESKTOP_PYTHON=.cache/stt-test-env/Scripts/python.exe;
  node ../../node_modules/@playwright/test/cli.js test e2e/model-speed-policy.spec.ts
  --workers=1 --retries=0 --reporter=list --output=../../.cache/model-speed-label-e2e-fixed
  PASS1 journey,exit0,11.3s overall. .cache/model-speed-label-e2e-fixed.log.
  Actual temporary backend/config/catalog routes, loopback model list (gpt-5.4), no
  inference or purchased capacity. Verified auto display/no write, keyboard link and
  focused field, cold save/readback, unchanged37-second window, cold label, deliberate
  normal selection and original unchecked static switch. Screenshot model-speed-cold.png
  viewed: label/link visible and unclipped in incumbent Codex UI.
- Initial E2E browser-route stub could not intercept Electron IPC; replaced it with
  actual loopback catalog/config setup. Next run reached/focused the real editor but
  rejected canonical URL percent-encoding; corrected only that test expectation.
  Failure logs retained at .cache/model-speed-label-e2e*.log.
- node apps/desktop/scripts/build.mjs: final source build PASS,exit0, including
  artifact freshness receipt. .cache/model-speed-label-build-accepted.log.
  git diff --check PASS,exit0; line-ending normalization notices only.

## Attack review and limits
Mode viewing and link navigation cannot normalize saved policy; UI tests assert no
save and actual Electron config readback agrees. Per-profile reads remain scoped;
existing profile tests were not rerun for this renderer-only change. Static mode
behavior remains covered by existing tests. Labels describe policy, never live capacity.
Full UI/full lint, narrow/accessibility/screen-reader, remote backend and live inference
acceptance remain open. No full PR-C/G2/release claim; G0 HOLD. No commit/push/merge.
Next bounded task: auxiliary-model provider/reasoning relevance and inheritance audit.
