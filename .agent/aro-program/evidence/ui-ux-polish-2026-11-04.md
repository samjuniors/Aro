# Evidence: P19 UI/UX, Animation & Layout Polish (OpenAI Apps SDK UI & Codex Visual Adaptation)

**Date**: 2026-11-04  
**Branch**: `aro/P19-ui-ux-polish`  
**Execution Context**: Windows x64 native environment, React 19.2.7, Tailwind 4.3.3, Radix UI 1.6.7, Electron.  
**Related Documents**: `docs/research/42-openai-apps-sdk-ui-and-desktop-polish.md`, `apps/desktop/DESIGN.md`, `.agent/aro-program/MASTER-ROADMAP.md`.

---

## 1. Summary of Changes

In response to founder directions regarding the OpenAI Apps SDK UI (`openai/apps-sdk-ui`) and OpenAI Codex visual language, we audited and polished key UI, UX, animation, and layout components across Aro Desktop:

1. **Design System Ratchet Restoration**:
   - Fixed `apps/desktop/src/components/onboarding/index.tsx` (replaced raw `shadow-lg` with standard token `shadow-nous`).
   - Ran `no-raw-visuals.test.ts`: 0 regressions, clean baseline adherence.

2. **Fresh Chat Intro & Suggestion Chips**:
   - In `apps/desktop/src/components/chat/intro.tsx`, eliminated non-standard `rounded-full`, arbitrary `shadow-(--aro-shadow-e1)`, and `active:scale-[0.98]`.
   - Standardized suggestion chips onto `rounded-control` (7px radius), `border-(--ui-stroke-tertiary)`, `bg-(--ui-bg-quaternary)`, and smooth 100ms hover transitions (`duration-(--aro-dur-fast) ease-(--aro-ease-standard)`).
   - In `apps/desktop/src/components/chat/intro.css`, established clean border and focus-ring states via `--aro-focus-ring`.

3. **Code Surface Framing**:
   - In `apps/desktop/src/components/chat/code-card.tsx`, added 1px hairline border in `border-(--ui-stroke-tertiary)`. Fenced code blocks now render with clean, distinct boundaries against all light and dark palettes without card-in-card visual noise.

4. **Scaffolding, Carets & Tool Micro-Interactions**:
   - In `apps/desktop/src/components/chat/disclosure-row.tsx`, calibrated disclosure caret transitions to design tokens (`duration-(--aro-dur-mid) ease-(--aro-ease-standard)` and `duration-(--aro-dur-fast)`).
   - In `apps/desktop/src/components/assistant-ui/thread/aro-tool-card.tsx`, aligned tool header hover and chevron rotation transitions to `--aro-dur-fast` (100ms) with `--aro-ease-standard`.

5. **Reduced Motion & Status Stack**:
   - In `apps/desktop/src/lib/use-enter-animation.ts`, added explicit `document.documentElement.dataset.motion === 'reduced'` check alongside system prefers-reduced-motion media query.
   - In `apps/desktop/src/components/chat/status-stack.css`, updated duration fallbacks to match tokenized 100ms (`--aro-dur-fast`) and added `:root[data-motion='reduced']` overrides.

---

## 2. Test Verification Log

| Suite | Scope | Result | Execution Time |
| :--- | :--- | :--- | :--- |
| `no-raw-visuals.test.ts` | Design system ratchet (0 raw values) | **PASS** (1/1) | 16.42s |
| `no-native-title.test.ts` | Native title attribute check | **PASS** (2/2) | 20.31s |
| `use-enter-animation.test.tsx` | Web Animations API enter hook | **PASS** (4/4) | 14.63s |
| `intro.test.tsx` | Chat intro multi-locale copy | **PASS** (2/2) | 1.33s |
| `status-row.test.tsx` | Status row activation & dismiss | **PASS** (1/1) | 0.71s |
| `expandable-block.test.tsx` | Overflow & disclosure toggling | **PASS** (1/1) | 0.78s |
| `diff-lines.test.tsx` | Syntax diff lazy fallback | **PASS** (1/1) | 0.35s |
| `typecheck` | Full TS compilation (4 tsconfigs) | **PASS** | ~85s |

---

## 3. Visual & Aesthetic Conformance

- **Color Contrast & Hairlines**: All adjusted components use tokenized `--ui-stroke-tertiary` (1px hairlines) and `--chrome-action-hover`.
- **Motion Parity**: All transitions strictly observe `--aro-dur-fast` (100ms) or `--aro-dur-mid` (150ms). Zero layout-property animations (`width`, `height`, `margin`, `padding`).
- **Typography**: 13px base text, 11px/12px metadata and badges, with tabular numerals for diff stats and durations.

