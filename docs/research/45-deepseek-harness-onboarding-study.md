# DeepSeek Harness onboarding study - 2026-11-05

Authorization class A: public source, MIT license, copyright DeepSeek 2026.
Owner explicitly requested research and implementation. No reference code, artwork, branding,
telemetry or dependencies imported. Implementation delegated to a separate session using only research44.
Reference: https://github.com/deepseek-ai/deepseek-harness
Tree resolved during research: fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159 (master).
Evidence type: source research, not a live app audit; no real account sign-in or reference installer run.
Selected source downloaded into a temporary research directory outside the repository.

## Install to workspace
- README offers Node/npx Web startup and pnpm source builds; local startup opens a browser.
- Desktop owns a dedicated native welcome window, separate from the full workspace renderer.
- Entry offers account sign-in or API key. Key entry also permits continuing without one.
- Sign-in opens the system browser, reports progress, offers link-copy/cancel, and distinguishes expiry from failure.
- After account credentials are stored the desktop enters the workspace; expired-account handling can reopen welcome.
- Account-based first use has a second introduction: welcome, funding, purpose, work-detail preference, completion.
- Purpose influences detail/developer preferences. Progress is persisted through the settings owner.
- Existing key metadata can complete the introduction without an account. Completed setup does not replay.

## Source evidence (paths relative to the reference repository)
- `README.md`: startup commands and preview limitations.
- `apps/desktop/src/main.ts`: welcome/workspace handoff and expired-session return.
- `apps/desktop/src/client/WelcomePage.tsx`: entry/key/account states, retry/cancel, key validation and focus.
- `apps/desktop/src/welcome-backend.ts`: credential metadata reads and write-only key submission.
- `apps/desktop/src/welcome-window.ts`: isolated preload and native window ownership.
- `apps/desktop/renderer/welcome.css`: native material, fixed actions, semantic palette and system text.
- `packages/client/ui-settings-account/src/client/DesktopOnboarding.tsx`: introduction sequence and back/skip.
- Same directory: `DesktopOnboardingEntry.tsx`, `onboarding-state.ts`: durable progress and completion gating.
- Same directory: `OnboardingProcessStep.tsx`: keyboard-operable detail choices.

## Comparison and disposition
| Area | Reference source | Aro source before change | Decision |
| --- | --- | --- | --- |
| Runtime | Native host then welcome | `desktop-install-overlay.tsx`: local/remote/install/retry | Adapt common orientation; keep runtime authority |
| Credentials | Account or key with browser handoff | `components/onboarding/flow.tsx`: OAuth/device/terminal/errors | Retain wider provider support; clarify active stage |
| Entry choices | Short initial action set | `onboarding/index.tsx`: Nous featured; OpenAI can be hidden | Expose OpenAI subscription and API key; disclose alternatives |
| Pending lookup | Distinct unresolved state | Picker's null guard followed the empty-provider key branch | Fix branch order to avoid flashing a key form |
| Completion | Stored progress and brief transitions | Store owns readiness, skip, scope and model assignment | Keep owners; shorten visual exit |
| Return | Completion skips introduction | Configured and deferred gates already bypass overlay | Preserve; contextualize requested credential recovery |
| Preferences/funding | Additional post-login pages | Existing Settings and backend free-tier state | Keep optional settings out of the mandatory path |

## Aro direction
Use a single Aro setup frame: runtime -> provider -> workspace. Local setup appears first.
Keep a readable task column, visible current stage, real provider names, explicit model confirmation,
and an immediate explore-first path. Returning users continue to their existing workspace;
recovery reuses provider setup without replaying installation. All actions use existing native/API seams.
No new backend hooks, durable flags, billing assumptions, account requirements or core tools.
See [implementation brief](44-aro-onboarding-redesign-spec.md) and ADR0025.
