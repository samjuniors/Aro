# Settings runtime screenshot capture & visual smoke matrix - 2026-11-03

Baseline: `codex/notion-roadmap-continuation` @ `0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce`; Windows 11.
Existing uncommitted work preserved across Settings, onboarding, and previous audit phases.

## Execution & Findings

Scrubbed inherited `ELECTRON_RUN_AS_NODE` environment variable (inherited from parent IDE shell, which caused Electron 40+ to interpret Chromium flags as Node options).
Executed the complete visual smoke matrix covering all 7 test specifications in real Electron across 9 test journeys:

1. **Appearance & Codex Shell (`e2e/settings-appearance.spec.ts`)**:
   - Verified navigation to Aro preferences (`#aro-appearance-settings`), theme switching (Codex Desktop vs. Obsidian), density/motion preference changes (`data-density="compact"`, `data-motion="reduced"`), and config backup export (`aro-config.json`).
   - Verified responsive layout across desktop (1220px) and narrow (720px) viewports with unclipped headers.
   - Captured: `appearance-desktop.png`, `appearance-narrow.png`.
2. **Palette & Shell Geometry (`e2e/palette-shell.spec.ts`)**:
   - Verified Codex rail (`.aro-codex-rail`), titlebar (`.app-titlebar`), sidebar, and composer geometry consistency across all 7 color palettes (Codex Desktop, Obsidian, Daylight, Nord, Ember, Paper, Ink).
   - Verified composer placeholder and input radius stability (`[data-slot="composer-surface"]`).
   - Captured: `codex-desktop.png`, `daylight-desktop.png`, `codex-narrow.png`.
3. **Credentials & Keyboard Navigation (`e2e/credential-navigation.spec.ts`)**:
   - Verified legacy route preservation for 7 query variations: `pview:accounts`, `pview:keys`, `pview:custom-endpoints`, `kview:tools`, `kview:settings`, `vault:credentials`, `vault:sources`.
   - Verified narrow viewport keyboard focus and Enter-to-navigate flow via dropdown menu items.
   - Captured: `credentials-wide.png`, `credentials-narrow.png`.
4. **Model Speed Policy & Auxiliary Disclosure (`e2e/model-speed-policy.spec.ts`)**:
   - Verified policy link from Model Settings to runtime tier (`agent.service_tier: auto -> cold -> normal`), preserving fast auto seconds (37s) without rewriting unchanged settings.
   - Verified auxiliary reasoning capability disclosure: known-false model hides selector and displays explicit `Edit reasoning override` action; keyboard reveal focuses combobox; switching models restores appropriate disclosure.
   - Captured: `model-speed-cold.png`, `auxiliary-reasoning-off.png`.
5. **Voice & STT Mode-Aware Links (`e2e/voice-setting-links.spec.ts`)**:
   - Verified Automatic STT presentation when `stt.provider` is unset in config.
   - Verified inactive voice link navigation reveals deep setting target (`stt.local.model`, `voice.gpt_live.instructions`, `tts.deepinfra.model`, `stt.deepinfra.model`) without activating unconfigured providers or losing inactive fields.
   - Captured: `stt-automatic.png`, `gpt-live-linked.png`, `tts-linked.png`, `stt-linked.png`.
6. **Onboarding Codex UI Overlay (`e2e/onboarding.spec.ts`)**:
   - Verified clean minimal Codex onboarding overlay on first run with empty config.
   - Verified OpenAI / OpenAI SDK as first-class choice and elimination of retro ASCII clutter.
   - Captured: `onboarding-overlay-actual.png`.
7. **Offline Boot Failure & Recovery Overlay (`e2e/boot-failure.spec.ts`)**:
   - Verified controlled boot error overlay presentation with connection settings and repair affordances when backend is offline/unreachable.
   - Captured: `boot-failure-error-state-actual.png`.

## Test Run Results

Command executed from `apps/desktop`:
```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE
$env:HERMES_DESKTOP_PYTHON = "E:/Projects/SamjuniorsProducts/Aro/.cache/stt-test-env/Scripts/python.exe"
node ../../node_modules/@playwright/test/cli.js test \
  e2e/settings-appearance.spec.ts \
  e2e/palette-shell.spec.ts \
  e2e/credential-navigation.spec.ts \
  e2e/model-speed-policy.spec.ts \
  e2e/voice-setting-links.spec.ts \
  e2e/onboarding.spec.ts \
  e2e/boot-failure.spec.ts \
  --workers=1 --retries=0 --reporter=list --output=../../.cache/settings-smoke-matrix
```

Result: **9 passed (1.1m), exit code 0**. All 15 screenshots saved to `.cache/settings-smoke-matrix`.
Zero visual clip regressions; canonical Codex UI layout and shell geometry preserved.

