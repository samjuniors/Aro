# Settings and Companion Windows validation, 2026-11-11

Acceptance is on hold. The working checkout is the isolated local branch
`validation/pr38-windows`. The owner checkout at `E:/Projects/SamjuniorsProducts/Aro` was inspected read-only. It was on `AroMain` at `428a56da555f8b80c7b0d1c69999e8d8ff82094a` with 165 local status entries before and after validation.

- [Draft integration PR #38](https://github.com/samjuniors/Aro/pull/38) was fetched at
  `712e7648fcdfe8e6faeb961e63808b4ae091686e`. The pinned and live `AroMain` ref was
  `f0ef52ced6e4be21fba1cb7c753cecfe2513f410`. The full clone confirmed 84 commits ahead,
  zero behind and 68 changed files.
- [Latest CI attempt for this head](https://github.com/samjuniors/Aro/actions/runs/42758480450)
  failed before assigning a runner to Detect affected areas (runner ID 0, zero steps).
  GitHub's branch API reported `protected: false` for `AroMain`.
- Windows console session was active. Windows reported an OK Realtek microphone and
  speakers. Actual microphone capture, permission grant/denial, device loss, playback,
  overlay click-through, keyboard navigation, screen-reader announcements, reduced
  motion, and 100%, 125% and 150% scaling still need hands-on acceptance. Installer
  upgrade/rollback, live provider and multi-profile acceptance and founder sign-off
  are also pending.

## Backend

Python 3.14.7, with `uv sync --locked --python 3.14 --extra web --group dev` in an isolated environment.

- Exact PR head passed 19 guard and real FastAPI endpoint tests. Another 26 config lock,
  write integrity, env reference and YAML preservation tests passed on that head.
- A real API regression test reproduced HTTP 400 on 513 valid changed leaves. The local
  fix aligns the bounded backend guard count with the desktop backup entry limit so
  import remains a single conditional write.
- After the fix, 46 tests passed (exit 0, two Pydantic deprecation warnings in the
  existing model router). Run with `HERMES_DISABLE_LAZY_INSTALLS=1` and
  `python -m pytest -q tests/test_aro_config_write_guard.py tests/aro_cli/test_aro_desktop_config_conditional_write.py tests/aro_cli/test_config_rmw_lock.py tests/aro_cli/test_config_save_integrity.py tests/aro_cli/test_config_env_ref_parity.py tests/aro_cli/test_config_yaml_comment_preservation.py`.

## Desktop

Node 24.20.0, npm 11.19.0 and Electron 40.10.2 on Windows 11 Pro.

- `npm run typecheck --workspace apps/desktop` exited 0 after correcting the guarded
  path traversal, Companion test callback and locale typing, regenerating the locale
  catalog and declaring the Electron test's WebSocket dependencies.
- Focused `npm run test --workspace apps/desktop -- --maxWorkers=3 <changed test files> scripts/i18n-keys.test.mjs`
  exited 0 with 107 tests across 20 files. It covers guarded autosave and its failure
  recovery, profile/gateway bindings, Companion state and Wisp rendering, the locale
  keys, and both the Aro and legacy Hermes source launch layouts.
- `npm run lint --workspace apps/desktop` still exited 1. The candidate had 165
  errors, all matched by file and message on pinned AroMain, which had 167. Lint
  reported zero errors on changed Desktop source and Electron files after fixing
  import order and braces. The full candidate lint run still reports 454 warnings.
- `npm run build --workspace apps/desktop` completed on Windows, including Vite,
  Electron main/preload bundles and native Windows dependencies. This was a local
  source build with the validation edits present.
- The broader desktop Vitest run was stopped after failures. Replaying the SSH,
  native-dependency staging and Linux tray suites on both checkouts reproduced the
  same 8 failures, with 108 passed and 4 skipped per checkout. The other broad failures
  were not fully classified.
- Source boot initially looked only under `hermes_cli` for the `serve` declaration.
  It could fall back to a dashboard build that is absent in an isolated checkout.
  The local fix recognizes `aro_cli` first and retains compatibility with legacy
  checkouts. Two voice Playwright journeys passed on the earlier build after pointing
  Electron at the isolated Python environment. The Appearance journey hit an outdated
  selector for the moved theme picker and was updated to check the canonical Theme page
  and Companion appearance persistence.

- The final Windows Playwright run exited 0 with **3 passed** from a fresh build.
  It used `playwright test e2e/settings-appearance.spec.ts e2e/voice-setting-links.spec.ts e2e/voice-provider-parity.spec.ts --workers=1`
  with `HERMES_DESKTOP_PYTHON` set to the isolated Python 3.14 environment.
  The built Electron app used the real local Aro backend and a mock inference provider.
  Appearance verified the Theme page, Wisp default, orb choice persistence, reduced-motion
  activation via keyboard, and the backup disclosure and export. Voice verified provider
  visibility and inactive deep links. The run retained traces plus desktop and 720 px
  viewport screenshots in the sibling `aro-pr38-verified-electron-results` directory.
Status and evidence are tracked in [Settings #26](https://github.com/samjuniors/Aro/issues/26)
and [Windows QA #25](https://github.com/samjuniors/Aro/issues/25).
