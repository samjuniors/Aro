# Aro installation and onboarding - reference-exact replacement

Owner correction, 2026-11-05: reject the previous Aro-native onboarding design.
Reproduce the supplied reference's install/onboarding geometry, interactions and motion.
Confirmed scope: install and onboarding ONLY. Preserve Aro backend and main workspace UI.
Nous is an ordinary optional provider, never recommended, preselected or mandatory at startup.
Owner authorized installing the reference executable and source study of gated screens.
Independent visual/behavior spec: implementers receive this and screenshots, not external code.

## Observed live reference
Installer: 600x600 white native window, rounded corners, thin outline; minimise/close top right.
Centered brand: circular icon about 120 square around y250; wordmark around y350.
Initial actions: location disclosure around y450, black Install now at y490 (120x44).
Location reveals path input x64/y434 width384 height34 and Browse x456; Install stays below.
Installing retains branding; thin track x64/y483 width472 height6, black progress fill,
short phase/percent centered around y524. Completion: Launch now checkbox and Finish.

Welcome: 600x700 native translucent pale-gray material. Compact 182px wordmark at x300/y94.
Title/tagline centered around y294/334, light geometric sans 24px/40; product name medium weight.
No setup rail, cards, boxed panels, provider marketing or recommendation badges.
Black Sign in button x180/y514 width240 height44 radius10; white Add API Key at y574.
Native minimise/close reachable above content. Restore/grow to main window after setup.
Key screen retains brand and bottom actions. Center heading y245, 20px/32 medium-light;
subtitle 16px/22 light. Input x80/y352 width440 height48, transparent, thin focus border, radius12.
Save and continue y514; Set up later y574; Back y640. Short cross-fades; reduced-motion honored.
Neutral hover and black primary, no blue call-to-action. Use native material/fallback,
never an image of the user's desktop. Use existing Aro icon/brand instead of reference trademarks.
Evidence: `.cache/deepseek-live-reference-2026-11-05/`.

## Aro behavior
Welcome has two paths: Sign in, Add API Key. Defer belongs on key setup.
Sign in opens a neutral provider list because Aro supports multiple accounts. OpenAI may lead,
but no provider is recommended or given Aro branding. Nous remains one ordinary option.
Key form uses real existing validation/persistence, with compact provider control rather than card grid.
Retain custom/local endpoints and model discovery. Account/device/terminal flows keep real
copy/reopen/cancel/retry controls in this frame. Model confirmation shows actual selected model,
permits Change, then explicitly continues to the existing workspace.
Configured return bypasses welcome; deferred return stays deferred. Real credential failures reopen
focused recovery. Manual add-provider can close. Free-tier acknowledgment remains backend-owned,
without new default Nous promotion or mandatory funding/account steps.
Local/remote runtime choice, real install/progress/error/retry remain supported using matching visuals.
Diagnostics live behind disclosure. No new prompt/tool/memory changes or state ownership.

## Ownership
Renderer: welcome/key/account/model/runtime, scoped styles, i18n, narrow native sizing enter/leave
with restoration if needed. Topical modules; no facade growth. Preserve existing startup-loader fix.
Installer: optional Windows NSIS EXE using existing packager/payload; preserve MSIX/updater contracts.
Dedicated build command, location selection, real extraction progress, optional launch and uninstall.
No fake progress/success, external accounts, credential mutation or copied reference trademarks.

## Gated introduction (source-derived, owner selected)
Reference account setup expands to a large onboarding surface after native welcome. It has an
intro, optional account funding, purpose choice and detail choice. Do not invent a funding service
for Aro BYOK; show real connected-model readiness in that slot. Remaining steps can reuse Aro's
existing display owners, never change agent capabilities or toolsets.
Purpose: centered title 28px/39, light subtitle16px/22 margin16, two broad choice tiles in one row
max width843 gap17, corners32, padding32, min-height222 (187 at short windows). Office/creative
and coding choices use small file/tool icons, title20px/28 and description15px/21. A dual choice
is allowed. Detail: three tiles max width1130 gap16, 40px icons, same radii/type: results only,
important steps, full details. Active tiles use a subtle rotating colored perimeter, 14s cycle;
hover/focus feedback is brief. Reduced motion stops rotation. Footer Back/Skip, centered 240x44 CTA.
These are explicit selections; reuse `setInterfaceMode` in store/interface-mode.ts (simple/advanced)
and `setToolViewMode` in store/tool-view.ts (product/technical), or existing supported display config.
Skip leaves existing preferences untouched. A new durable wizard completion owner is unnecessary:
hold the selected presentation steps before existing provider/model confirmation completes.
Do not replay for configured/manual/recovery users. Native window may grow for these steps and
restore to normal workspace bounds on completion. Public-source evidence is not claimed as live use.

## Verification
Compare at identical 600x600 installer and 600x700 welcome/key sizes.
Exercise real readiness, key/back/defer/recovery, returning bypass and model selection.
Build/inspect EXE and actual Electron welcome; distinguish fixtures/live backend/auth limitations.
Update superseded design docs. Gated reference screens use public source as owner selected.
