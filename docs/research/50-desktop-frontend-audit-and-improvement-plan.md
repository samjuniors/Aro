# Aro Desktop front-end audit and production improvement plan

Date: 2026-11-24. Scope: `apps/desktop` renderer (UI, UX, layout, theming,
motion and micro-animation, accessibility, i18n, onboarding, states).
Electron main/IPC and backend are out of scope except where they surface in UI.

## 0. Method and limits

- **Static audit** of `apps/desktop/src` against the project's own contracts:
  `DESIGN.md`, `LAYOUT-UX.md`, `AGENTS.md`, `LIVE-PARITY-AUDIT.md`,
  `docs/research/44-aro-onboarding-redesign-spec.md`.
- **Visual evidence**: the installed-app E2E screenshots from 2026-11-23
  (`apps/desktop/test-results/aro-direct-stdio-chat-*/*.png`, light theme, 1220×800).
- **Not done**: no live run this pass. No Node runtime is on this machine's PATH, so
  the dev server, vitest, and the `/aro-design` gallery could not start. Every
  layout finding below is from the screenshots or the code. Phase 0 makes
  live verification possible first.

Severity: **P0** loses work or blocks; **P1** visible defect or contract
violation on a core screen; **P2** polish or consistency; **P3** nit.

---

## 1. Executive summary

The foundations are strong. There is a written design contract, a token file,
a raw-visuals ratchet, a reduced-motion clamp, Radix primitives, 12 locales and
an onboarding gate with sound state authority. The gaps are **drift and
layering**. Newer Aro surfaces were built faster than the contract was applied
to them, and the theme and CSS systems have grown by stacking layers.

Top 10 issues:

1. **Floating cards cover transcript content.** In the screenshot, the pinned
   summary card covers the error card text and the user bubble. The toast covers
   the telemetry consent strip, and both sit on the composer.
2. **The in-app "Reduce motion" setting does not reach JS animations.**
   `motion/react` reads only the OS media query (`useReducedMotion`), and there
   is no `<MotionConfig>` tied to `data-motion`.
3. **Approval area animates `height`** for 220ms (`approval.tsx:130-138`). This
   breaks the "safety approvals render at 0ms" and "never animate layout" rules,
   and it shifts the approve/deny buttons while they appear.
4. **Most Aro-specific surfaces skip i18n.** 27 of 29 `src/aro/*.tsx` files
   don't use `useI18n`. There are about 170 literal `aria-label`, `placeholder`
   or `title` strings and about 65 literal JSX text nodes, so 11 locales show
   English in those places.
5. **Too many theme systems.** There are about 19 skins in `themes/presets.ts`,
   six Aro themes in `tokens.css`, plus `codex-theme.css` and `charcoal.css`,
   VS Code import and user themes. Contrast is promised for "six themes", and no
   test checks WCAG contrast across all of them.
6. **CSS override stack.** `styles.css` (3,937 lines) and `host-theme.css`
   (3,655 lines) carry about 290 `!important` across the import chain, with
   seven Aro and Codex layers loaded after them. Specificity fights are already
   documented in comments (`tokens.css:410`).
7. **Onboarding never offers appearance.** There is no theme or mode step
   (only the Windows installer seeds a mode), and no step indicator in the
   presentation steps. The "purpose" answer is mostly discarded.
   `presentation-steps.tsx:69-72` writes the interface mode twice.
8. **Incident UX is duplicated and leaks internals.** One failure shows an
   inline red card, a toast and a composer placeholder at once. The toast text
   shows the raw IPC error (`Error invoking remote method 'her…`).
9. **Primitive drift.** There are about 60 files using the raw `Loader2`
   spinner against 16 using the `Loader` primitive, a `window.confirm` in
   `local-models-model-rows.tsx:104`, 63 arbitrary spacing values and 84 raw
   `duration-*` classes.
10. **Visual defects in the composer and chrome.** A stray caret overlaps the
    mic button, the permission chip shows the lightning icon twice, the model
    chip label changes between states ("mock-model" and "Mock Model"), the rail
    avatar renders as a broken placeholder, and the error card's action buttons
    are pills.

---

## 2. Findings by area

### A. Layout and composition

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| L-1 | P1 | The pinned summary overlays the transcript and covers error text and the user bubble at about 1220px. The contract says it should not resize the column, but nothing keeps content out from under it. | screenshot `test-finished-1.png`; DESIGN.md "Shared layout" |
| L-2 | P1 | The recovery toast is anchored over the composer's right half. The telemetry consent strip sits under it and is cut off ("Bounded counte…"). Notices have no shared stack or avoidance zone. | both screenshots |
| L-3 | P2 | The inline error card appears with and without a dismiss X in two states of the same incident. | compare the two screenshots |
| L-4 | P2 | The composer uses two status languages at once: placeholder "Reconnecting to Aro…" and a toast "Offline workspace". | `native-after-worker-kill.png` |
| L-5 | P2 | 63 arbitrary `p/m/gap-[…]` values, concentrated in `aro/ui.tsx` (7), `overlay-view.tsx` (5), `composer/index.tsx` (3). | grep |
| L-6 | P3 | Session title has no measured truncation strategy at narrow widths (not verified live). | needs Phase 0 |

### B. Theming and visual system

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| T-1 | P1 | About 19 user-selectable skins (github, catppuccin, everforest, solarized, cyberpunk, slate…) plus "Aro Signature" (codex) and Charcoal. Only six are covered by the design contract, so the rest are untested surfaces. | `themes/presets.ts` |
| T-2 | P1 | There is no automated WCAG contrast matrix (theme × mode × glass × role pair). `ensureContrast` is used at runtime but nothing proves its results. | no `*contrast*` test |
| T-3 | P1 | About 290 `!important` (host-theme 143, styles 97, tokens 12, codex layers about 30). Override-by-cascade-order is fragile. | grep |
| T-4 | P2 | 459 hex literals in `presets.ts`, duplicating `tokens.css` palettes (obsidian, daylight, nord, paper, ink, ember exist in both). There is no single source of truth. | `presets.ts:446-700` vs `tokens.css:414-700` |
| T-5 | P2 | `bg-white` and `text-white` literals outside sanctioned places: `tree-group.tsx:950`, `screen-hero.tsx:177-184` (raw emerald, red and amber status dots), `wslg-window-controls.tsx:19`. Webview `bg-white` backings are legitimate and should get `design-allow`. | grep |
| T-6 | P2 | Mixed theme vocabulary: skin, theme, palette, preset, shell profile. Users see "Color Theme" plus mode plus glass plus accent override, and there is no live preview grid. | `appearance-settings.tsx` |

### C. Motion and micro-animation

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| M-1 | P1 | `motion/react` animations ignore `data-motion='reduced'`. Only `useReducedMotion()` (OS query) is checked in 4 files. | `card-stack.tsx`, `approval.tsx`, `fallback.tsx`, `file-tree.tsx`, `diff-count.tsx` |
| M-2 | P1 | Approval activity row animates `height: 0 → auto` over 220ms, which moves the approve/deny card. | `approval.tsx:130-138` |
| M-3 | P2 | `card-stack.tsx:70` transitions `min-height` (layout) with an `impeccable-disable` comment. This needs to be either an ADR exception or a transform-based collapse. | `card-stack.tsx:69-70` |
| M-4 | P2 | 84 raw Tailwind durations in TSX (`duration-150/200/300/500`) and 88 raw `ms` transitions in CSS bypass `--aro-dur-*`, so timing drifts and token restyles miss them. | grep |
| M-5 | P3 | **Downgraded after reading the code:** `Loader2 animate-spin` is the working convention for small inline action spinners (even `Button`'s own `loading` state, `action-status.tsx` and `connector-card.tsx` use it). `Loader` (the math-curve canvas) is for page and panel loading at 16 to 64px. DESIGN.md 6.7 reads as if `Loader` replaces both; clarify the doc rather than migrate ~90 call sites blind. | `button.tsx:115` |
| M-6 | P3 | `kanban.css` has keyframes with no local reduced-motion guard. The global clamp covers it, so this is a consistency item only. | `kanban.css:42` |
| M-7 | P2 | There is no micro-interaction inventory: send/stop morph, copy confirmation, tool-row expand, sidebar row enter, toast enter/exit and theme crossfade aren't specified or reviewed together. | — |

### D. Accessibility

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| A-1 | P1 | Onboarding detail tiles are single-choice but use `aria-pressed` toggle buttons. They need `role="radiogroup"` and `radio`. | `presentation-steps.tsx:84` |
| A-2 | P1 | 45 `outline-none` without a paired `focus-visible` style. Each needs checking that a ring still shows. | grep |
| A-3 | P2 | `window.confirm` breaks the focus, theming and i18n contract. | `local-models-model-rows.tsx:104` |
| A-4 | P2 | Status shown by color alone: `screen-hero.tsx:177` status dot. | grep |
| A-5 | P2 | No automated axe pass in E2E. Keyboard-only journeys are listed as open in `LIVE-PARITY-AUDIT.md`. | — |

### E. i18n and copy

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| I-1 | P1 | 27 of 29 `src/aro/*.tsx` have no `useI18n`. Worst offenders: `AroSidebar` (14 literal attrs), `AgentsView` (10), `CodexNavigation` (7), `right-sidebar/launchpad` (7), `right-sidebar/index` (7). | grep |
| I-2 | P2 | Raw technical text reaches users ("Error invoking remote method 'her…"). Error copy should map to cause and next step, with the raw text behind Details. | screenshot |
| I-3 | P2 | User-visible upstream names: "live Hermes session subagents" (`AgentsView.tsx:242`) and the WeChat setup copy (`messaging/index.tsx:1002`). | grep |

### F. Onboarding and first run

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| O-1 | P1 | No appearance step (theme, mode, chat text size) on macOS, Linux or a Windows reinstall. | `components/onboarding/*` |
| O-2 | P2 | Presentation steps have no "step n of 2" trail, which spec 44 requires ("truthful three-stage trail"). | `presentation-steps.tsx` |
| O-3 | P2 | The "Office" purpose is collected and then ignored. Only `coding` affects the outcome. Either use it (suggested starter prompts, default tool view) or remove the question. | `presentation-steps.tsx:67-72` |
| O-4 | P2 | Interface mode is written as `advanced` and then possibly `simple`. That is two persisted writes and a possible flash. | `presentation-steps.tsx:69-72` |
| O-5 | P2 | "Skip" sits after the primary button in the footer and is styled the same as "Back". | `presentation-steps.tsx:95-108` |
| O-6 | P2 | Two spinner idioms in one flow (`Loader2` and `Loader`). | `flow.tsx:156,324,377` |
| O-7 | P3 | The first-run product tour (`driver.js`) starts only from the onboarding-chat signpost. There is no "Replay tour" entry in Help. | `onboarding-chat/signpost.ts:33` |

### G. States and feedback

| ID | Sev | Finding |
|---|---|---|
| S-1 | P1 | One incident shows on three surfaces (inline card, toast, composer). Rule: an incident gets one owner surface. Others get at most a quiet badge. |
| S-2 | P2 | Error-card actions are four equal-weight pills (Retry, Open logs, Send diagnostics, Copy). Retry should be primary and the rest should go in an overflow menu. |
| S-3 | P3 | **Corrected after reading the code:** the rail avatar already renders a two-letter monogram (`CodexProfileMenu.tsx:50,63`). It looked broken only because the monogram has low contrast on `--aro-ink-4`. Contrast fix only. |
| S-4 | P2 | Composer chrome: stray caret over the mic, duplicate lightning glyph on "Full access", model label switches between id and display name. |

### H. Product and privacy (decision needed)

| ID | Sev | Finding |
|---|---|---|
| P-1 | P1 | "Send diagnostics to Nous", "Send usage stats to Nous" and the `SHARED_METRICS_DOCS_URL` that points at Nous docs are still wired in an Aro-branded fork. The "Help improve Aro?" consent wording promises Aro while the destination is upstream. Decide whether to retarget, disable or disclose, then align the copy. |

---

## 3. Improvement plan

Each phase is one or more focused PRs. Each phase ends with live screenshots
in the theme matrix plus a green `no-raw-visuals` ratchet that does not grow.

### Phase 0: Make verification possible (blocker, about 1 day)
- Fix the dev toolchain (Node 22/24 on PATH) and document it in `BUILDING.md`.
- Add a Playwright **visual regression lane** for `/aro-design` and five
  journeys: fresh chat, active chat with an error, approval pending, settings
  appearance, onboarding. Cover obsidian and daylight, glass on and off, and
  LTR and RTL.
- Add an **axe-core** check to those journeys (fail only on serious and
  critical issues; record a baseline).
- Exit criterion: screenshots exist for every row of the matrix above.

### Phase 1: P1 layout and state bugs (about 3 days)
- L-1: give the pinned summary a collision rule. At widths where the card
  overlaps the reading column, reserve an inline-end gutter with
  `scroll-padding` and `padding-inline-end` on the transcript container (no
  reflow on toggle), or dock the card into the header disclosure.
- L-2 and S-1: create one **notice host** with stacking, max 3 visible and a
  composer avoidance zone. Route the toast, consent strip and recovery banner
  through it. Inline incident cards own the failure, and the toast is
  suppressed when the inline owner is visible.
- I-2: map the error taxonomy to human copy. Raw text goes behind Details.
- S-4 and S-3: composer chrome fixes and an avatar monogram fallback.
- Tests: notice-host stacking invariant, plus a test that one incident renders
  one owner surface.

### Phase 2: Motion system unification (about 3 days)
- Wrap the app in `<MotionConfig reducedMotion={…}>` driven by the
  `data-motion` axis plus the OS query. M-1 is then fixed everywhere.
- Add a `src/aro/motion.ts` exporting token-mirrored JS constants
  (`DUR.fast = 0.1`, `EASE.outQuint`, …) so JS and CSS share one scale.
- M-2: approvals render at 0ms. Replace the activity row's height animation
  with opacity plus a reserved row, or a `grid-template-rows: 0fr→1fr` collapse
  that only runs when the row is not adjacent to a pending approval. M-3 gets
  the same treatment or an ADR exception.
- M-4: add a codemod mapping `duration-100/150/200/300` to the token classes,
  and add raw `duration-\d+` to the ratchet.
- M-5: replace `Loader2 animate-spin` with `<Loader size="sm">` and add
  `Loader2` to a lint ban.
- M-7: write the **micro-interaction spec** (send↔stop morph, copy-check
  swap, row hover reveal, disclosure caret, toast enter/exit, theme crossfade
  limited to `color`/`background-color` at `--aro-dur-base`, sidebar row
  enter). Implement it, add each to the gallery, and verify 60fps with
  `npm run perf`.

### Phase 3: Theme consolidation (about 4 days)
- **Curate**: keep the Aro set (obsidian, daylight, nord, ember, paper, ink,
  Signature, Charcoal). Move the community skins (catppuccin, everforest,
  solarized, cyberpunk, github, nous*, classic, midnight, mono, slate) to an
  "Community themes" group that is installable or hidden, using the user-theme
  mechanism already in place. Map retired names in `RETIRED_SKINS`; never
  delete a saved user setting.
- **One source**: generate the `presets.ts` palettes for Aro themes from
  `tokens.css`, or the reverse (choose one; add a parity test). T-4.
- **Contrast matrix test** (T-2): for every theme × light/dark × glass, assert
  text-primary/secondary/tertiary on canvas, panel and menu reach ≥4.5:1, and
  hairlines and focus ring reach ≥3:1. Use `@hermes/shared/color`.
- **Appearance UX** (T-6): a live preview grid (thumbnail per theme in the
  current mode), Mode segmented control, glass slider, accent, chat text size,
  and "Reduce motion" in one page with instant preview.
- **CSS layering** (T-3): introduce `@layer reset, tokens, host, aro, codex,
  components, utilities` in `styles.css`. Then lower `!important` with a
  ratchet (`important-count.baseline.json`) that only shrinks.

### Phase 4: Onboarding v2 (about 4 days, follows spec 44)
- Add an **Appearance** stage between provider and workspace: Light, Dark or
  System cards with live preview, a theme row (curated set only), and chat
  text size. Everything previews instantly, and Skip keeps the defaults.
  Persist through the existing theme context (no new completion flag).
- Add a stage trail: Runtime → Provider → Appearance → Workspace, with
  `aria-current="step"`; it is not clickable forward.
- Fix A-1, O-3, O-4 and O-5: radiogroup semantics, compute the interface mode
  once, put Skip as a quiet link on the start side, and use "Office" to pick
  starter prompt suggestions on the empty chat (real prompts only, no fake
  sessions).
- Add a **first-session coach**: three non-blocking hints (composer, model
  picker, workspace panel) shown once, plus Help → "Replay tour" (O-7).
- Use `ONBOARDING_EXIT_MS` and the motion tokens for stage transitions
  (translate 8px plus fade, 220ms in and 150ms out, instant under reduced
  motion).
- Tests: stage trail semantics, plus a test that appearance choice persists
  and applies before the workspace mounts.

### Phase 5: i18n sweep (about 3 days)
- Move every literal in `src/aro/*`, `app/right-sidebar/*`,
  `chat/session-header.tsx` and `composer/*` into `en.ts` with all locales
  filled (or `defineLocale` overlay fallback).
- Add a lint rule (`i18next/no-literal-string` scoped to JSX text and
  `aria-label|placeholder|title`) with a ratchet baseline.
- I-3: replace user-visible "Hermes" with Aro where the text describes Aro.

### Phase 6: Accessibility hardening (about 2 days)
- A-2: audit the 45 `outline-none`. Each either uses the primitive ring or
  gets `focus-visible:ring-(--aro-focus-ring)`.
- A-3: replace `window.confirm` with `ConfirmDialog`.
- A-4: pair status dots with icon or text, and use `--aro-status-*` tokens.
- Do keyboard-only runs of the ten journeys in `LAYOUT-UX.md` §8 and log them
  in `FRICTION.md`.
- Add a `prefers-contrast: more` check in the gallery.

### Phase 7: Ratchet tightening and docs (continuous)
- Lower `no-raw-visuals` baselines per PR. Extend the scanner with raw
  `duration-\d+`, `Loader2`, `window.confirm` and `bg-white` (allow-listed
  webviews).
- Update `DESIGN.md` (motion constants, notice host, theme curation, setup
  appearance stage) and `LIVE-PARITY-AUDIT.md` in the same PRs.

### Decision needed before Phase 1
- **P-1 telemetry and diagnostics destination**: retarget to Aro, disable, or
  keep Nous with explicit disclosure.
- **T-1 theme curation**: approve the curated set and the "Community" group.

---

## 4. Definition of done (whole program)

- Every journey in `LAYOUT-UX.md` §8 has a passing visual-regression snapshot
  in obsidian and daylight, glass on and off, LTR and RTL.
- Contrast matrix test green for every shipped theme.
- `motion/react` and CSS both respect the in-app and OS reduced-motion
  settings; approvals render at 0ms; no layout-property animations without an
  ADR.
- Zero literal user-facing strings in the lint scope; all 12 locales resolve.
- `!important` count and `no-raw-visuals` baselines lower than today.
- axe: no serious or critical issues on the audited journeys.
- First run on a clean profile reaches the workspace with the user's chosen
  appearance applied before the shell paints.

---

## 5. Phase 1 progress (2026-11-24, unverified: no Node on PATH)

Done in code, not yet run or visually checked:
- **L-2 / S-1 (partial):** `offline-runtime-banner.tsx` moved from bottom-right over the composer to top-center under the titlebar, so it no longer covers the composer or the consent strip. Its three strings now come from `t.boot.offlineBanner` (en, fr, de, es; ar/ru fall back). Warning icon uses `--aro-status-warn`. Existing tests match the English text, which is unchanged.
- **S-4 (partial):** the "Full access" pill no longer shows a second bolt when YOLO is on, because that mode already uses the bolt icon.

Deliberately not changed:
- **L-1:** DESIGN.md states the Codex pinned summary overlays the transcript at every width and must not move the reading column. Covering content on narrow panes is therefore the spec, not a regression. Needs a product decision (dock into header below ~1360px?) before code.
- **I-2 (raw IPC error text) and the model-label flip (mock-model / Mock Model):** the first needs the error taxonomy source; the second appears to come from the mock model in E2E. Not touched.

**L-1 decision (2026-11-24): dock into header.** `pinned-summary.tsx` now measures the chat pane with a ResizeObserver and sets `data-docked` below 1352px; `codex-task-chrome.css` renders the card as a full-width sheet attached to the header edge. `DESIGN.md` updated. Known limit: while open, the sheet still covers the top of the transcript (up to 45vh); a true in-flow push-down was not attempted blind. Unverified live, no tests added yet.

**L-1 follow-up: push-down.** Docked sheet now pushes the transcript down: the header gains the measured sheet height via `--aro-summary-dock-h` (instant, not animated). Supersedes the 'still covers' limit above. Unverified live; risk: header `position`/overflow assumptions and a one-frame jump on toggle.

**I-2 (partial):** added an `ipcBridge` cause in `boot-failure-cause.ts` (plus one test) so `Error invoking remote method…` shows a plain headline in the offline banner; raw text stays in details. Also fixed `Aro' background service` -> `Aro's` in five `en.ts` strings (a rebrand typo). Untested: no Node.

## 6. Phase 5 progress: i18n sweep (2026-11-24, untested: no Node)

Done: `src/aro/AroSidebar.tsx`. About 45 literals (session/project menus, search, nav labels, rename/delete dialogs, bot conversations, audit drawer headings) now read from a new `aroSidebar` namespace (types + en + fr + de + es; ja/zh/zh-hant/ru/ar fall back to English through `defineLocale`).

Still English in that file: the audit-drawer counters (`{n} scheduled`, `open`, `registered`, `items`), "Start a session", and the Aro/Codex recents variants' surrounding copy. These need function-valued keys.

Remaining, in order: `AgentsView`, `CodexNavigation`, `right-sidebar/launchpad`, `right-sidebar/index`, `embedded-hub-picker`, `RulesView`, `OnboardingDoctorView`, `BrowserPreview`, `voice-agent-orb`, `composer/index`, `approval-mode-pill` (its mode labels and descriptions), `session-header`, `env-pill`, `pinned-summary*`, `offline`-style banners. Then the lint rule + ratchet from Phase 5. Must run `npx vitest run src/i18n` and the renderer typecheck before merging.

**Phase 5, round 2 (untested):** `CodexNavigation.tsx` (rail, back/forward, application menus) now uses a new `aroNav` namespace; `approval-mode-pill.tsx` uses `aroApproval` (mode labels/descriptions, YOLO row, hardline note, error toasts; trigger label/tip are function-valued). en/fr/de/es added; others fall back. The unused `tooltip` field was dropped from the nav destinations table. Existing approval-pill tests assert English strings that are unchanged. Remaining: `AgentsView`, `right-sidebar/launchpad` and `index`, `embedded-hub-picker`, `RulesView`, `OnboardingDoctorView`, `BrowserPreview`, `voice-agent-orb`, `composer/index`, `session-header`, `env-pill`, `pinned-summary*`.

**Phase 5, round 3 (untested):** `right-sidebar/launchpad.tsx` (all 11 tool labels/details, nav aria-labels, search, "Open pages") -> `aroLaunchpad`; `aro/AgentsView.tsx` attributes, title, description, placeholders (`aroAgents`; description now says "Aro" instead of "Hermes", closing I-3 for that string). AgentsView body text nodes (headings, buttons, empty states, form labels) are still English; `AgentsView.test.tsx` asserts `Coding Agent Adapters`, unchanged in English. Remaining: `right-sidebar/index`, `embedded-hub-picker`, `RulesView`, `OnboardingDoctorView`, `BrowserPreview`, `voice-agent-orb`, `composer/index`, `session-header`, `env-pill`, `pinned-summary*`.

**Phase 5, round 4 (untested):** `aroShell` keys (en/fr/de/es) wired into `right-sidebar/index.tsx` (workspace header, tabs, filter), `chat/session-header.tsx` (history search, recents, actions), `composer/env-pill.tsx` (added `useI18n`), `chat/voice-agent-orb.tsx` (added `useI18n` in `VoiceAgentOrb`). English text unchanged. Remaining: `embedded-hub-picker`, `RulesView`, `OnboardingDoctorView`, `BrowserPreview`, `composer/index`, `pinned-summary*`, Agents page body text, and the audit-drawer counters in `AroSidebar`.

**Phase 5, round 5 (untested):** `aroRules` (RulesView), `aroDoctor` (OnboardingStrip + AroDoctorPage attributes/labels), `aroBrowser` (BrowserPreview; hook bound as `tr` because a tab variable is named `t` there), `aroSummary` (pinned-summary + pinned-summary-content, including the hide/show toggle labels). Not done: `composer/index.tsx` (repo chooser, drop zone, slash/refs aria; needs per-component scope check), `embedded-hub-picker`, Doctor strip dynamic step text, Rules/Agents/Browser body text nodes, sidebar audit-drawer counters.

**Phase 5, round 6 (untested):** `aroHub` -> `embedded-hub-picker.tsx` (13 strings); `aroComposer` -> `composer/index.tsx` (slash/refs aria, drop zone, repo chooser incl. function-valued `noReposMatch`, set-default-dir). Both files already had `useI18n` in scope; only literals were replaced. Left in English on purpose: the `DEMO` badge. Phase 5 list now empty except body text of Agents/Rules/Browser/Doctor pages and the sidebar audit-drawer counters; next step in the plan is the no-literal-string lint rule with a ratchet baseline.

**Phase 5, lint rule (untested):** added `apps/desktop/src/i18n/__tests__/no-literal-ui-strings.test.ts` plus a baseline generated by an equivalent Python scan (120 files, 112 attribute and 224 text-node hits). It is a vitest ratchet modeled on `no-raw-visuals` rather than an ESLint rule, so it needs no new dependency. Skips `i18n/`, `test/`, `debug/`, `__tests__`, `DesignSystemAro.tsx`; lines with `i18n-allow:` are exempt. Heuristic limits: it misses strings inside expressions/template literals and can over-count generic `>Foo<` shapes; both are harmless to a ratchet. Risk to check on first run: the JS and Python scans may differ on a few lines (unicode/`\b` edge cases), which would show as a small grew/shrank diff; fix by running `UPDATE_RATCHET=1 npx vitest run no-literal-ui-strings` once after confirming no real regressions. Top remaining files: `app/chat/index.tsx`, `aro/TasksBoard.tsx`, `aro/ReviewHunks.tsx`, `right-sidebar/overview-section.tsx`, `aro/AroTitlebar.tsx`.

**Phase 5, round 7 (untested):** `aroTitlebar` (AroTitlebar quick-settings menu and tooltips), `aroOverview` (right-sidebar overview section), `aroTasks` (TasksBoard header, filter, new-task form, empty state; hook bound as `tr` because `TaskCard` uses a prop named `t`). Baseline regenerated from the same scan, so counts only dropped. Left alone on purpose: file-type badges (`TS`, `JS`, `MD`, `CSS`, `DV`), TasksBoard toast messages and the blocked-dependency tooltip (inside `TaskCard`). Still in the top of the baseline: `app/chat/index.tsx` (16 text), `aro/ReviewHunks.tsx` (13 text, 3 attrs), `aro/AroRepoBar.tsx`, `right-sidebar/review/index.tsx`, `aro/HeroMoments.tsx`.

**Phase 5, round 8 (untested):** `aroReview` -> `aro/ReviewHunks.tsx` (title, clean-tree hint, restore checkpoint, comment/accept/reject/jump/ask-agent buttons, hunk aria-labels as function-valued keys, comment placeholder); toasts and one `InlineHint` variant left. `app/chat/index.tsx` had no real hits: its 16 "text" hits were TypeScript generics (`=> Promise<…>`). The ratchet's text regex now excludes `=>` and `->` (`(?<![=-])>`) in both the test and the baseline generator; baseline regenerated: 76 files, 97 attribute and 108 text hits (down from 120 / 112 / 224, partly from the false-positive fix). Next by count: `right-sidebar/review/index.tsx`, `AroRepoBar`, `HeroMoments`, `CostHud`, `AroBridgeView`, `ToolTimeline`, `EditorDeepLink`, `companion-presentation-settings`.

**Phase 5, round 9 (untested):** `aroReviewPane` -> `right-sidebar/review/index.tsx`; `aroRepo` -> `aro/AroRepoBar.tsx` (added `useI18n`); `aroCost` -> `aro/CostHud.tsx` (added `useI18n`). Left: `DEMO` badge, `aro/HeroMoments.tsx` (animated demo gallery with fake content, not product UI; candidate for `i18n-allow` or exclusion rather than translation). Baseline regenerated: 74 files, 85 attribute, 90 text hits. Next by count: `AroBridgeView`, `ToolTimeline`, `EditorDeepLink`, `companion-presentation-settings`.

**Phase 5, round 10 (untested):** `aroBridge` (AroBridgeView), `aroTimeline` (ToolTimeline: approval card, "You", transcript title, streaming label), `aroIde` (EditorDeepLink), `aroCompanion` (companion presentation settings); `useI18n` added to each. `aro/HeroMoments.tsx` (demo gallery, fake content) is now excluded from the ratchet (`SKIP_FILES`) instead of translated. Left: BridgeView's demo-mode sentence with inline `<strong>` (needs rich-text key), brand `Aro` labels, `DV` badge. Baseline: 71 files after the exclusion. Next by count: `aro/live.tsx`, remaining `TasksBoard` toasts, then the long tail.

**Phase 5, round 11 (untested):** `aroLive` (`aro/live.tsx`: SourceBadge titles, SessionPicker) and `aroPanels` (right-sidebar terminal, search, git, fleet, plan sections; `useI18n` added to all but terminal). `plan-section.tsx` has an arrow param named `t` in a `filter` callback; it shadows only inside that callback and does not use translations, but a no-shadow lint rule could flag it. Baseline regenerated: 65 files, 62 attribute, 58 text hits. Remaining are one-to-three-hit files: TasksBoard leftovers, `overview-section` (file-type badges), billing, settings overview, pet overlay, quick entry, window controls, message reactions, zoomable.

**Phase 5, round 12 — long tail (untested):** new groups `aroBilling` (cost dashboard, plan section), `aroAppearance`, `aroProject` (AroProjectDialog), `aroZoom` (zoomable toolbar), `aroPet` (pet overlay), `aroSettingsGroups`, `aroWindow` (WSLg window controls), `aroQuick` (quick entry). Baseline: 56 files, 42 attribute, 48 text hits. Skipped on purpose: `shell/aro-model-menu-panel.tsx` (hit at line 307 sits in a different component than the one with the hook; needs a read), `thread/message-reactions.tsx` (three arrow-function components), `TasksBoard` toast strings, billing/vault/safety one-offs. Caveats to verify: `components/ui/zoomable.tsx` is a design-system primitive and now calls `useI18n` (the context has an English default, so it renders without a provider; but DESIGN.md says primitives stay stateless — decide whether to pass labels as props instead); pet overlay and quick-entry are separate windows, so confirm they mount the locale provider if non-English text is expected there.

## 7. Phase 2 progress (2026-11-24, untested: no Node)

- **M-1 fixed in code:** new `src/lib/use-motion-reduced.ts` (`useMotionReduced`: OS query OR `html[data-motion='reduced']`, live via MutationObserver + `useSyncExternalStore`). `scroll-to-bottom-button`, `tool/approval`, `tool/fallback` and `ui/card-stack` now use it instead of motion's OS-only `useReducedMotion`. One invariant test added (`use-motion-reduced.test.tsx`). Existing tests that mock `motion/react`'s `useReducedMotion` still work because the new hook calls it. Still unchecked: motion components not using the hook (`file-tree`, `diff-count`, `AmbientSpaceLayer` read the attribute themselves).
- **M-2 fixed in code:** the approval activity row (`approval.tsx`) now enters at full height instantly (`initial={{ height: 'auto', opacity: 1 }}`), so it no longer grows 220ms above the approve/deny controls; only its exit still animates.
- Not done: M-3 (card-stack `min-height` transition), M-4/M-5 codemods, motion spec (M-7).

**M-4 done in code (untested):** all 84 raw Tailwind durations (`duration-75|100|120|150|200|300|500`) in 56 `.ts/.tsx` files were rewritten to the existing token utilities (`duration-aro-fast|mid|slow|panel|hero`; mapping 75/100/120 -> fast, 150 -> mid, 200 -> slow, 300 -> panel, 500 -> hero). Timing therefore shifts slightly (200 -> 220ms, 300 -> 260ms, 500 -> 450ms) and now follows the reduced-motion token clamp. `no-raw-visuals` gained a `rawDuration` metric with an implicit zero baseline, so any new raw duration fails. `duration-0` is intentionally untouched. Raw `ms` in CSS (88 sites) is not covered yet.
**M-3 decision:** left as is. `card-stack.tsx` animates `min-height` over 220ms behind a deliberate `impeccable-disable` comment to avoid a chat snap; converting it to a transform needs a live look, so treat it as a documented exception until verified.
**M-5 not done:** `Loader2 animate-spin` -> `Loader` migration (about 60 files) remains.

**M-5 (2026-11-24): not migrated, by decision.** Mass-swapping about 90 `Loader2 animate-spin` sites for the `Loader` canvas would change what small button/row spinners look like (a particle curve at 12px) in places I cannot see. Proposed instead: (1) amend DESIGN.md 6.7 to name `Loader2` as the inline-action spinner and `Loader` as the page/panel loader; (2) only fix flows that mix both, e.g. `onboarding/flow.tsx` uses `Loader2` at lines 156 and 324 but `Loader` at 377 for different roles, which is already correct under that split. Needs a product call, not a codemod.

**M-5 resolved (docs only):** DESIGN.md 5 and 6.7 now name `Loader2 animate-spin` as the inline action spinner and `Loader` as the page/panel loader. No code change.

## 8. Verification (2026-11-24, Node 26.12.1 installed via winget)

- **Typecheck** (`tsc -p tsconfig.json --noEmit`): 9 errors, all in 5 files this work never touched (`gateway-event/lifecycle.ts`, `billing/use-charge-poller.ts`, `themes/backend-sync.ts`, `themes/index.ts`, `themes/skin.ts`): `@hermes/shared/skin`, `/billing-policy`, `/charge-settlement` have no path alias in `tsconfig.json` and so do not resolve. Pre-existing. Zero errors in edited files.
- **Tests:** `vitest run src/i18n src/lib src/aro src/app/chat/composer`: 301 files, 2691 tests pass. Wider run over `src/aro src/app/{chat,right-sidebar,settings,shell} src/components`: 573 of 576 files pass; 3 failing files are all pre-existing at HEAD: `no-native-title` and `no-raw-visuals` (both from `embedded-hub-picker.tsx`: 2 `<Button title=` and 5 legacy `rounded-md`, present in HEAD) and `version-details.test.tsx` (expects "hermes desktop" text). The new `no-literal-ui-strings` ratchet, its Python-generated baseline, `use-motion-reduced` and `boot-failure-cause` tests all pass.
- **Lint:** my 105 changed files had 34 `sort-imports` and 2 `sort-named-imports` errors (new `useI18n` / `use-motion-reduced` imports inserted out of order). Fixed with `eslint --fix` restricted to those rules (other rules turned off so unrelated code was not rewritten). Remaining lint findings (curly, padding-line, sort-jsx-props, unused imports in `ui/templates.tsx`) are pre-existing.

**Pre-existing failures fixed (2026-11-24):** `embedded-hub-picker.tsx`: both `<Button title=…>` replaced with `<Tip>` (bulk-update tip wrapped in a span so it shows while the button is disabled; new `aroHub.bulkUnavailable` key in en/fr/de/es), and five `rounded-md` replaced with role radii (outer panel `rounded-panel`, nested boxes and fields `rounded-control`). `version-details.test.tsx`: expectations updated to the rebranded strings (`+ aro desktop`). Note for a product decision: the CLI command is still `hermes desktop`, so the user-facing "aro desktop" wording in `en.ts` (versionDetailsDistribution*Desktop) may name a command that does not exist. After these fixes: `src/components/ui/__tests__`, `src/app/capabilities`, `src/i18n` all green.

## 9. Live visual check attempt (2026-11-24): blocked

Started the renderer alone with Vite (`.claude/launch.json` config `aro-renderer`, port 3000, which the app treats as standalone "design mode"). The page loads but the splash never clears: the standalone bridge stub in `src/main.tsx` is incomplete. First crash: `desktop.onBackendExit is not a function`; after adding a Proxy default for unknown `on*` members, the next: `api.onControl is not a function` (`window.hermesDesktop.api` is stubbed as a function but code reads members off it). That is a chain of missing Electron bridge members, so `/aro-design` and the shell cannot render outside Electron today. The Proxy experiment was reverted; nothing under `src/` changed. Options: (a) finish the design-mode stub (make `api` an object with no-op `on*` members and `request`), which also unlocks the gallery screenshots promised in DESIGN.md 14; (b) run the real Electron dev app (`npm run dev` needs the Python backend); (c) drive the Playwright e2e that produced the 2026-11-23 screenshots. None of the layout/motion changes (docked summary, offline banner position, approval row) has been seen on screen yet.

## 10. Design-mode stub finished; first live look (2026-11-24)

- **Done:** `src/lib/design-mode-bridge.ts` (`withInertBridge`: stable deep proxy; unknown members resolve, `on*` return an unsubscribe, other calls resolve `null`) wraps the standalone stub in `src/main.tsx`, and design mode now settles the boot store as finished. Test: `design-mode-bridge.test.ts` (passes). `npm run dev:design` / the `aro-renderer` launch config (port 3000) now reaches the shell: a boot-failure card appears (`connection` is null in the stub), "Continue offline" opens the workspace.
- **Seen live (1220x800, light):** the offline banner is now off the composer (composer and "Reconnecting to Aro…" placeholder fully visible). At the first position (`top-14`) it covered the session header, so it moved to `top-28`. Remaining: the "Aro couldn't start" toast still overlaps the banner for its lifetime (same incident on two surfaces, finding S-1), and the stub's `getConnection: () => null` is why that boot error fires.
- **Not seen:** docked pinned summary, approval row, `/aro-design` gallery (not reached by hash route in this shell), onboarding. Those need session data or the route wired; next step is to give the stub a fake connection and a seeded session.

## 11. Seeded-session visual check (2026-11-24)

- **Tooling:** `src/lib/design-mode-seed.ts` + `?seed=1[&approval=1]` on the port-3000 build (`aro-renderer` launch config) drops a fake session, 4 messages and an optional pending approval into the stores. Flow: open `http://localhost:3000/?seed=1&approval=1`, click "Continue offline" on the boot-failure card.
- **Verified live at 1220x800 (pane about 930px, under the 1352px dock threshold):** the pinned summary docks under the header as a full-width sheet and pushes the transcript down (no overlap with messages); the approval card renders fully with Reject / Always allow / Run; the offline banner, now at `bottom-40`, sits above the composer and covers neither the composer, the header, nor the sheet (`top-14` covered the header; `top-28` covered the docked sheet).
- **Observed, not fixed:** the docked sheet is about 20px taller than its single "No activity" row (extra padding at the bottom); the stub's boot error toast and the banner still report one failure twice (S-1).
- **Still unverified:** approval row enter timing (no animation seen, as intended), reduced-motion toggle, wide-pane (>1352px) floating card, dark themes, onboarding.

## 12. Wide layout and dark theme (2026-11-24, seeded session)

- **1800x900 (pane about 1400px, over the 1352px threshold):** the pinned summary floats in the right gutter, does not overlap the 736px reading column, and the transcript is not pushed down. Approval card and composer unobstructed.
- **Dark (Shift+X):** after the transition settles, the transcript, approval card, summary card, banner and composer are all legible. A mid-transition frame briefly showed a light composer and sidebar row with dark text; it resolved within about a second (not investigated further).
- **Nit:** the offline banner centers on the window, not the chat pane, so on wide layouts it sits left of the composer's center.
- **Not checked:** onboarding (needs a fake gateway: provider list and OAuth requests; the stub resolves them `null`), the Reduce-motion toggle, the other seven themes.

## 13. Phase 4 (partial): onboarding presentation steps (2026-11-24)

`components/onboarding/presentation-steps.tsx` now has three steps (purpose, detail, **appearance**) with a "Step n of 3" counter. Appearance offers System / Light / Dark tiles (reusing `t.settings.modeOptions`) and applies the mode live through `useTheme().setMode`, so it persists exactly like the Settings toggle. Single-choice steps use `radiogroup` / `radio` + `aria-checked` (A-1); the purpose step stays a multi-select `group` with `aria-pressed`. The interface mode is written once (O-4). New keys: `aroOnboarding` (en/fr/de/es). Test: `presentation-steps.test.tsx`; onboarding and i18n suites pass (19 files, 97 tests); no type or lint errors. Correction to O-1: the Settings toggle exists but setup had no appearance step; this adds it. **Not seen on screen:** reaching this view needs the fake gateway (onboarding runs only after provider setup). Not done: theme grid, chat text size, runtime/provider/appearance/workspace stage trail, "Office" purpose still unused (O-3), first-session coach (O-7).

## 14. Onboarding seen live (2026-11-24, design mode, dark, 1220x800)

- **How:** `?onboarding=1` (in `design-mode-seed.ts`) waits 8s for the stub's boot failure, clears the offline state, opens `$gatewayState`, and puts the overlay on the "model connected" screen. Not a real gateway: no WebSocket server was built, because the overlay only needs store state to show; real provider lists and sign-in remain unexercised.
- **Seen:** model-confirm screen, then the three presentation steps: "Step 1 of 3" purpose (two tiles), "Step 2 of 3" detail (three tiles), "Step 3 of 3" appearance (System / Light / Dark tiles with icons, Dark preselected and highlighted, primary button reads "Enter workspace"). Layout, hierarchy and tile states look consistent with the setup frame.
- **Findings:** (1) a fixed System / Light / Dark toggle already sits top-left on every setup screen, so the new appearance step duplicates it; decide whether to keep the step and remove the toggle (it is small and always visible) or drop the step. (2) A setup notice reads "Hermes gateway is not connected" (user-visible upstream name, I-3). (3) Clicking Light on step 3 crashed the shell behind the overlay (`AroTitlebar` / `SessionHeader` read `undefined.find/.length`) because the inert bridge returns `null` for profile and session data once the gateway state is forced open; a design-mode stub artifact, not seen in the earlier seeded-session runs, so live application of the mode from the step is still unverified.

**Decision (2026-11-24): keep the appearance step, drop the setup toggle.** Removed the fixed System/Light/Dark `SegmentedControl` from `SetupFrame` (and its `.aro-setup-theme-toggle` CSS); the mode is now chosen only in step 3 of the presentation steps. Consequence: the runtime and provider screens before it no longer have a mode switch (they follow the OS or the saved mode). `setup-frame.test.tsx` now asserts the toggle is gone; new `presentation-steps.theme.test.tsx` uses the real `ThemeProvider` and verifies choosing Dark/Light toggles `html.dark`, which closes the earlier "live apply unverified" gap at test level. Onboarding suite: 8 files, 21 tests pass; typecheck clean for these files.


## 15. Phase 3 + 6 progress (2026-11-24)

- **Contrast ratchet (T-2, done):** `src/aro/__tests__/theme-contrast.test.ts` parses the six Aro palettes in `tokens.css` and checks 14 text/status pairs per theme (4.5:1 text, 3:1 marks/ink-4). Token values were not edited (DESIGN.md 3 forbids it), so the 14 current shortfalls are recorded as KNOWN with their ratios; the test fails on any new shortfall, any worsening, or a stale entry that now passes. Real findings: `ink-3` on `raise` misses 4.5 in 5 of 6 themes (down to 4.00 in nord), `ink-4` misses 3:1 in all themes (2.55 to 2.95), `on-iris` on `iris` misses in obsidian (3.89) and paper (4.25), and `ink-3` on `bg` in paper (4.45) and nord (4.4985). Fix path: add new tokens, then retire KNOWN entries. Not covered: glass on/off, the 19 community skins, theme-by-theme `host-theme.css` overrides.
- **Focus rings (A-2, partly done):** of 45 `outline-none` without a same-line focus style, 24 had no focus style within 10 lines. Triage: 9 interactive controls lost their keyboard ring (terminal tab button, keybind rebind button, pane tab and its close button, browser URL field, two IDE handoff fields, template search field); each now has `focus-visible:outline-2 ... outline-ring` (inset variants inside clipped tabs). Left alone as intended: programmatic-focus containers (`tabIndex={-1}`), bare inputs inside a focus-styled wrapper, cmdk items (selection styled by `data-selected`), and the HeroMoments demo. 106 test files (618 tests) around the touched components pass; focus appearance itself not viewed.

**AA tokens added (2026-11-24):** each of the six palettes in `tokens.css` gained `--aro-ink-3-aa` (>= 4.5:1 on bg, raise and hover), `--aro-ink-4-aa` (>= 3:1 on bg and raise) and `--aro-iris-solid` (>= 4.5:1 with `--aro-on-iris`; equals `--aro-iris` where it already passed: nord, ember, ink). Values were computed by mixing the old token toward the palette's primary ink in 1% steps until the ratio cleared the threshold, so hue is preserved; no existing token value changed. `host-theme.css` now points the three tertiary-text bridges (`--ui-text-tertiary`, `--dt-muted-foreground`, `--conversation-scaffold-meta`) at `--aro-ink-3-aa` with the old token as fallback, so tertiary/metadata text meets 4.5:1 app-wide (slightly lighter on dark themes, darker on light ones). `theme-contrast.test.ts` gained a test that the AA tokens pass with no allowance; `src/aro` (36 files) and `ui/__tests__` pass. The 217 direct `text-aro-ink-3` and 312 `text-aro-ink-4` class uses are NOT migrated (no utilities exist for the new tokens yet), so KNOWN shortfalls in the old tokens remain until those call sites move or the utilities are added. Not viewed on screen.

**Live check of the AA tokens (2026-11-24) caught a regression, now fixed.** The default theme is `codex` (light, `#F7F7F3`), whose palette lives in `codex-theme.css`, not `tokens.css`. It did not define the new tokens, so `--aro-ink-3-aa` inherited obsidian's `#7d869d` from the `:root` default and light tertiary text dropped to about 3.2:1 (from 6.4:1). Fix: codex dark, codex light and charcoal now define `--aro-ink-3-aa`, `--aro-ink-4-aa` and `--aro-iris-solid` as aliases of their own (already passing) values; a test now requires every palette file that overrides `ink-3` to define its AA twin. Measured in the running app across all eight palettes (codex, charcoal and the six tokens.css themes): tertiary text is 4.98 to 7.29:1 on both bg and raise. Dark codex not toggled live, only measured via the same rule.

## 16. Decisions applied (2026-11-24)

- **Telemetry (P-1): disabled.** `src/lib/telemetry-policy.ts` (`TELEMETRY_UPLOAD_ENABLED = false`) closes every upload path: the consent strip/dialog are never offered, Send diagnostics is hidden and `requestSendDiagnostics` is a no-op, saved metric preferences are clamped to `send: false`, and the Privacy settings page shows a short notice (`aroPrivacy.uploadsClosed`). Local logs and copy/open are unchanged. Flip the flag only once an Aro-owned endpoint exists and the copy names it.
- **Themes (T-1): curated.** `ARO_THEME_NAMES` / `isAroTheme` in `themes/presets.ts`: the Appearance picker (already limited to these eight by a local set, now shared) and `/skin` cycling lead with the eight Aro themes; `/skin list` shows the other built-ins under "Community themes"; saved choices and `/skin <name>` still resolve them. The two-system default (`DEFAULT_SKIN_NAME = 'nous'` in the theme context vs `aro.theme = codex` in `main.tsx`) was not touched and needs its own look.
- **Notice host (S-1): minimal form.** A boot failure was reported twice: the blocking boot-failure overlay and an "Aro couldn't start" toast that lingered over the offline banner. The two `notifyError` calls in `use-gateway-boot.ts` are now `logErrorToDesktopLog` (exported from `store/notifications.ts`), so the overlay, then the banner, is the single owner and the log line is kept. Seen live in design mode: after "Continue offline" only the banner remains. Not built: a general stacking notice host with avoidance zones (toast vs consent strip vs banner) and the composer "Reconnecting to Aro…" placeholder still repeats the state.
- **Commits:** 9 grouped commits (tooling, motion, durations, themes/AA tokens, onboarding, layout, i18n, focus, docs) plus one each for telemetry and theme curation on `feat/aro-native-chat-transport-issue-48`. Intermediate commits are not guaranteed to typecheck on their own (the i18n key groups live in one commit used by earlier ones); the branch tip is.

## 17. First-session tour (O-7, 2026-11-24)

`lib/first-session-tour.ts` plans up to three highlight steps over the existing `lib/tour` engine (composer, model control, workspace toggle), each skipped when its target is not visible, so the tour never points at nothing. It starts once (global flag `aro.desktop.firstSessionTourSeen.v1`, set when it starts, so a dismissed run never nags) from `FirstSessionTourHost` after setup is finished and the gateway is open, 1.5s later, without moving focus or navigating. Help > Replay tour (`CodexWindowToolbar`) forces a run. Copy: `aroTour` (en/fr/de/es). Tests: plan, once-only and force behavior. Seen live in design mode via Help > Replay tour: "Ask anything here" (1 of 2) over the composer with Previous/Next/close, narrow pane skipped the model step as designed. Honest limit: in the Codex shell there is no `right-pane-toggle` handle, so the workspace step is currently never shown (the header's new-tab button means "New chat" once a session starts, so it is deliberately not used as a fallback); the tour is effectively composer + model until the workspace toggle gets a `data-tour` handle. The auto-start path (gateway open and configured) was not exercised live; only the replay.

**Tour handle (2026-11-24):** the Codex shell has no persistent workspace toggle (`TitlebarControls`, which owns `right-pane-toggle`, is not rendered there). The session header's "+" button is the workspace toggle only on an empty draft, so it now carries `data-tour="right-pane-toggle"` only then (`session-header.tsx`). Result: the workspace step shows on a fresh chat, which is when the tour auto-starts, and is skipped once a session has messages (including Help > Replay tour in a started session). `src/app/chat` (184 files) passes; not re-viewed live.

**ink-3/ink-4 migration, done by redirect (2026-11-24):** instead of editing about 530 call sites, `--color-aro-ink-3` and `--color-aro-ink-4` in `tokens.css` now resolve to `--aro-ink-3-aa` / `--aro-ink-4-aa` (old token as fallback), so every `text-aro-ink-3|4` (and `bg-`/`border-` uses of the same colors) gets the AA value. Measured live on seven palettes (codex, obsidian, daylight, nord, ember, paper, ink): ink-3 on bg 5.29 to 6.37:1, ink-4 on bg 3.23 to 5.32:1. Side effect to eyeball: ink-4 is also used for decorative dots, hairlines and placeholders, which shift slightly. The KNOWN list in `theme-contrast.test.ts` still describes the original `--aro-ink-*` tokens, which still exist and are only used directly by CSS that names them; shrinking that list is the remaining cleanup. `src/aro` and `ui/__tests__` pass.

**Correction: the "two theme defaults" concern is not a bug (2026-11-24).** With `localStorage` fully cleared (no `aro.theme`, no `hermes-desktop-theme-v2`) the app boots to `data-theme=codex`, light, `--aro-bg #F7F7F3`, so the default is Aro Signature as DESIGN.md says. `DEFAULT_SKIN_NAME = 'nous'` is only the legacy skin id; `applyTheme` in `themes/context.tsx` falls back to `localStorage aro.theme || 'obsidian'` only for non-Aro skins (community themes). No code change.

## 18. Design-mode test lane (Phase 0, 2026-11-24)

`npm run test:design` (apps/desktop; `playwright.design.config.ts`, specs in `e2e/design/`) runs the renderer alone in Chromium via Vite on port 3000 (design mode), no Electron or backend. It opens the seeded session with a pending approval (`?seed=1&approval=1`, "Continue offline"), then, in a light and a dark project at 1220x800 with reduced motion: (1) compares a screenshot (timestamps masked, 2% pixel tolerance; Windows baselines committed under `e2e/design/__screenshots__/`), and (2) runs axe-core (wcag2a + wcag2aa) and fails on any serious or critical rule id not in `AXE_BASELINE`. Added `axe-core` as a devDependency of apps/desktop (`^4.14.0`; the repo's 14-day registry quarantine rejected 4.14.1 and npm picked the newest eligible 4.14.x), and installed Playwright's Chromium locally (`playwright install chromium`). The main Electron config ignores `design/**`. First run: 4 tests, passing on the second run (snapshots stable).
**Real finding from axe (baselined, not fixed):** `color-contrast` serious on `.bg-aro-amber-tint` (the "Approval Required" label) and `.bg-aro-mint-tint`, in both themes. Fix needs status-on-tint tokens; remove the `AXE_BASELINE` entry when done. Not covered yet: other screens (onboarding via `?onboarding=1`, settings, wide layout), the CI job, Linux/macOS baselines, and a gallery route (none exists).

## 19. Status-on-tint contrast fixed (2026-11-24)

New per-palette tokens `--aro-amber-fg` and `--aro-mint-fg` (each palette in `tokens.css`, plus codex dark, codex light and charcoal), computed by mixing the status color toward the palette ink until it reads >= 4.5:1 on both its own tint (13% amber, 12% mint over bg) and the bg; Tailwind utilities `text-aro-amber-fg` / `text-aro-mint-fg`. 21 class strings in 13 files that paired `text-aro-amber|mint` with `bg-aro-amber|mint-tint` now use them (e.g. the "Approval Required" label, review and overview badges, CostHud tones). `theme-contrast.test.ts` gained a test that both foregrounds pass on tint and bg in every tokens.css palette. Rose, cyan, sky and iris followed on 2026-11-26: `--aro-{rose,cyan,sky,iris}-fg` in all nine palette blocks (each equals the base hue where it already passed; `iris-fg` equals `iris-soft` except paper and codex light, where soft fell to 4.27 and 3.21 on its tint), 23 `text-aro-{hue}` and 11 `text-aro-iris-soft` tint pairs moved to the `-fg` utilities, and the test covers all six hues plus a guard that codex/charcoal blocks define all six together. Shortfalls fixed on tint: daylight rose/cyan/sky, nord rose/sky, paper rose/cyan/sky/iris, obsidian and charcoal iris, codex light cyan/sky/iris. A live check (real `Badge` in a scratch page, computed colors, all nine palettes) confirmed every tinted badge at >= 4.51:1 and found plum failing too (codex light 2.21, nord 3.89, paper 4.37, daylight 4.38); `--aro-plum-fg` was added the same way and the test now covers seven hues. Axe on the seeded session now passes in light and dark with an empty baseline.
**Lane hardening:** the first run of `test:design` was silently testing a different project's dev server (another app held port 3000 and `reuseExistingServer` adopted it). The lane now uses port 3100 (design mode needs no special port: it activates whenever the Electron bridge is absent) and `reuseExistingServer: false`; `.claude/launch.json` moved to 3100 as well. axe exclusions must go in the *context* argument, not the options (my first attempt did not apply), and the translucent application menu bar is excluded because in plain Chromium its backdrop is the bare canvas (dark #a5adb5 on #56575a, 3.18), a gray that does not exist in the app.

**Onboarding in the lane: tried, not shipped (2026-11-24).** An `?onboarding=1` spec (walk the model-confirm screen to step 3, screenshot and axe) failed on the first click in all four runs: the seed fires 8s after load to outlast the stub's boot failure, but the boot hook's retries put the app back into offline mode (which hides the overlay) and, once the gateway state is forced open, the shell behind the overlay crashes on stub-null data (`SessionHeader` reads `.length` of undefined). It worked by hand once, so it is timing-dependent. Doing this properly needs a fake gateway (a WebSocket server answering `profiles.list`, `session.list`, provider and model options) rather than store seeding; the spec was removed rather than committed flaky.

## 20. Fake gateway (2026-11-24)

`apps/desktop/e2e/design/fake-gateway.mjs` (Node, `ws`): an HTTP + WebSocket stand-in for the backend on port 3101 that answers JSON-RPC over `/api/ws` and REST under `/api/*` from small fixtures, answers anything unknown with `{}`, records every method in `GET /__calls`, and lets specs flip state with `POST /__state` (`configured`). In design mode, `?gateway=3101` makes the `main.tsx` stub return a real token connection and route `desktop.api` through `fetch` to it. The renderer then runs its real boot, readiness (`setup.status`) and provider requests end to end: no store seeding, no boot-failure card, no stub-null crashes. First screen seen: the real "Welcome to Aro" (Sign in / Add API Key). The lane (`npm run test:design`) now starts it as a second `webServer` and has `gateway.spec.ts`: the welcome screen, and the API key form reached by clicking, each in light and dark with a screenshot and axe (no serious or critical violations). **10 of 10 lane tests pass** (the 4 seeded-session ones plus these 6).
Honest limits: provider sign-in (`design-oauth` / `design-device` fixtures exist but the OAuth start/poll endpoints return `{}`), the configured shell (home, sessions, settings pages need more fixtures such as `session.list` content, `model.options`, `/api/config` shape), and the default-workspace calls (`dir` of null) still produce console warnings. Next step is to grow fixtures one screen at a time, using `/__calls` to see which requests a screen makes.

**Fixtures grown (2026-11-24):** with `configured: true` the fake gateway now answers `setup.runtime_check`, `model.options`, `pet.info`, `wake.status`, `session.active_list`, `projects.*`, `client.capabilities` and the REST reads the boot makes (`/api/model/info`, `/api/profiles/sessions[/sidebar]`, `/api/cron/jobs`, `/api/tools/terminal/backends` with a ready local backend, ...). The real configured shell now boots without any seeding: new-chat home ("What should we build in Aro?"), Settings overview and Settings > Appearance. `gateway.spec.ts` covers all three in light and dark (screenshot + axe). **22 of 22 lane tests pass.**
**Real a11y defect found and fixed:** axe `aria-prohibited-attr` (serious) on settings pages: `tree-group.tsx` put an `aria-label` ("Zone options for ...") on a bare `display: contents` div; it now has `role="group"`. 232 pane-shell tests pass.
Still open: the model picker shows "No models found" (needs a `model.options` provider fixture with models), provider sign-in (OAuth start/poll fixtures), session list content, and the other Settings pages.

**Model picker + OAuth fixtures (2026-11-24):** the fake gateway returns two model providers with models, pricing and capabilities from `model.options` / `/api/model/options`, and answers `/api/providers/oauth/:id/start` (device code `ABCD-1234` or PKCE) and `/poll/:session` (pending until `POST /__state {approved:true}`, then approved and configured). `gateway.spec.ts` gained the open model picker (Aro menu > Browse models): screenshot plus axe in light and dark. **26 of 26 lane tests pass.**
**First-session tour validated by accident:** on a configured, connected app the tour starts by itself ("1 of 3", the workspace step present on a fresh chat), which is the auto-start path that had not been exercised; the lane now sets `aro.desktop.firstSessionTourSeen.v1` so screenshots stay stable.
**Real findings baselined, not fixed (model-picker):** `aria-required-children` (the `role=menu` contains a search textbox and a tablist), `aria-hidden-focus` (Radix hides `#root` while the modal menu is open), `color-contrast` (`opacity-70` tertiary text; the emerald "Free" badge on its tint, light theme). **Sign-in not covered:** clicking "Sign in" on the welcome screen went straight to the chat home with a spinner rather than a provider/code screen, so the OAuth fixtures are in place but no spec drives them; the free-tier sign-in path needs its own look.

**Picker a11y (2026-11-24):** `color-contrast` fixed in `model-catalog-menu.tsx` (the emerald "Free" badge and the selected Free tab now use `text-aro-mint-fg` on `bg-aro-mint-tint`; the dimmed provider label lost its `opacity-70`), baseline entry removed, lane 26/26. Two structural findings remain baselined with reasons: `aria-required-children` (a `role=menu` holding a search box and tabs; needs a combobox/listbox popover redesign) and `aria-hidden-focus` (Radix hides `#root` under a modal menu; likely noise, verify with a screen reader). I did not change the menu's role: Radix items require a `menu` parent, so a quick override would break the items.

**`!important` ratchet (Phase 7, 2026-11-24):** `src/aro/__tests__/css-important.test.ts` plus `css-important.baseline.json` count `!important` per CSS file (comments excluded): 306 across 15 files today (`host-theme.css` 143, `styles.css` about 97 are the bulk). A file may not gain one; drops must be recorded with `UPDATE_RATCHET=1 npx vitest run css-important`. Not done: the `@layer` restructure that would let the count actually fall.

## 21. `@layer` restructure: attempted, measured, reverted (2026-11-24)

**Safety net built first.** `e2e/design/computed-styles.spec.ts` (skipped unless `COMPUTED_OUT` is set) dumps ~45 computed properties for every element on 10 lane screens (welcome, home, settings overview and appearance, seeded session; light and dark), and `e2e/design/diff-computed.mjs <before> <after>` diffs two dumps. Two captures of the same code differ by **0** elements, so any diff is real. Use it for any CSS refactor.
**Attempt:** put `host-theme.css`, `codex-*.css` and `charcoal.css` into `@layer aro-host, aro-codex` via `@import ... layer(name)`, leaving `tokens.css` as is (it contains `@theme` and `@utility`, which Tailwind cannot nest in a layer: "`@utility` cannot be nested").
**Result: not behavior-neutral.** 354 of 401 elements changed on the dark home screen (and 530/596, 786/838, 887/941, 363/416 on the others): text color `#E9ECEF -> #EAECF3` (obsidian's palette winning over codex's), the rail profile button `13px -> 10px`, the titlebar gaining a background and a border, button font weights `500 -> 400`. Cause: once those files are layered, every unlayered rule (the many top-level rules in `styles.css`, codicon, katex) beats them regardless of specificity, and `!important` declarations invert across layers (earlier layer wins), which flips the order the 306 existing `!important`s were written against. I reverted `styles.css`; no CSS changed.
**What a real restructure needs:** (1) layer `styles.css`'s own top-level rules too (not only `@layer base/utilities/components` blocks) while keeping `@theme`/`@utility`/`@custom-variant` top level; (2) re-derive each `!important` for the inverted layer semantics (likely drop most, and re-add the few that fight third-party unlayered CSS); (3) iterate with the computed-style diff until it reads IDENTICAL on every screen, extending the screens (chat with messages, panels, dialogs, onboarding steps) first. That is a multi-step project, not a one-line import change.

## 22. i18n ratchet cleared (2026-11-26)

The `no-literal-ui-strings` ratchet now reads zero. About 60 strings moved to a new core group `aroUi` (en/fr/de/es; the full sentences on the Agents, Bridge, billing and connector-setup cards are split into keyed parts around their `<strong>` brand names, and the Tasks/Review toasts on the touched lines moved too). The eight Bot Mode strings went to the plugin's own catalog (`plugins/hermes-bots/i18n.ts`, en/ja/zh/zh-hant), per that plugin's rule that it owns its strings. Brand names, file names, avatar initials, date formats, header names and a DOM selector carry `i18n-allow:` markers instead. The ratchet only sees capitalised JSX text and five attributes, so prose split across lines (e.g. more of the billing page) is still English. Found while doing it: the Tasks board's Split button only showed a toast claiming the agent split the task. Fixed the same day: Split opens the session's chat (`requestRoute`) and appends a split request to its composer (`aro/chat-handoff.ts`, acked insert that fails closed with a warning notification); the agent does the real split through its todo list once the user sends. Review's "Ask agent to fix" had the same shape (it only added a local comment); it now keeps the comment on the hunk and hands "fix this review comment in <path> (hunk <header>): <comment>" to the chat through the same helper (`aro/chat-handoff.ts`). Not checked live: design mode has no Git bridge, so the Review page shows no hunks.

## 23. Design lane grown (2026-11-26)

Seven new screens, each with a light and dark screenshot and an axe check with an **empty** baseline: Settings Credentials, Models & Providers, Gateways, Main model, Passwords & Logins, Plan & Usage, and the home screen with a populated sidebar (`sessions` state in the fake gateway, three fixed rows), plus a test that clicking a recent session routes to it. The lane is now 58 tests (10 computed-style harness tests skipped by design).
Fake gateway: fixtures for `/api/skills`, `/api/tools/toolsets`, `/api/config/schema`, `/api/audio/elevenlabs/voices`, `/api/model/auxiliary`, `/api/model/moa`, `plugins.manage`, `vault.*`, and the batched sidebar sessions route (the old `{ sessions, total }` was the wrong shape). Design-mode bridge stub: `getConnectionConfig`, `getConnection`, `getConnectionFor` and `getAgentRoster` returned `null` synchronously while the real preload returns promises, which crashed the Gateways page on `.then`.
Real issues the new screens found and fixed: four unnamed select triggers on Main model (provider, model, reasoning, MoA preset); on Plan & Usage, an unnamed budget progress bar, two number inputs without labels, and two green-on-green chips below 4.5:1 (now the AA mint pair).
Not covered yet: MCP, Plugins and Connectors settings (more fixtures needed; MCP crashes on `.find` of an unanswered shape), provider sign-in end to end, Review with real diffs. Seen in the light Main-model screenshot: the window controls at the top right were nearly invisible in light theme. Fixed the same day: those are the in-page WSLg caption buttons (`app/shell/wslg-window-controls.tsx`), hardcoded `text-white` and `hover:bg-white/10`; they now use `text-foreground` and the theme's control hover/active backgrounds (close keeps the Windows red), and the maximize/restore labels are translated. The native Windows overlay was already theme-aware (`electron/titlebar-overlay-width.ts`). Lane baselines refreshed.

