# Research Note 42: OpenAI Apps SDK UI & Codex Visual Polish for Aro Desktop

**Date**: 2026-11-04  
**Context**: Continuation of founder request from 2026-11-03 ("cleans user interface onboarding minimilistic and professional acording to codex ui or use openai sdk") and 2026-11-04 ("now use the open ai sdk to improve the complete desktop app ui ux animation layout etc").  
**Authority**: `docs/research/36-three-source-intake.md` (lines 160-164), `apps/desktop/DESIGN.md` (v2 consolidated), `.agent/aro-program/MASTER-ROADMAP.md`.

---

## 1. Background & Reference Architecture

In late 2026, OpenAI published the [OpenAI Apps SDK UI](https://github.com/openai/apps-sdk-ui) (`@openai/apps-sdk-ui`), a React 18/19 and Tailwind 4 component library providing the native visual and interaction language for ChatGPT Apps and Canvas interfaces. Alongside the OpenAI Codex Desktop app, this design language represents the benchmark for professional, developer-first AI workbenches.

Per Aro's architecture rules (`docs/research/36` §164):
> **Decision: RESEARCH / conditional ADAPT** for selected controls only. Preserve the current design system, token values, state/action adapters, and backend contracts. Review CSS/global reset scope, theme behavior, accessibility/focus/keyboard/reduced-motion states. Do not wholesale vendor third-party runtimes or install unverified npm closures.

Aro Desktop already operates on a unified Codex shell geometry (`data-aro-shell="codex"`) featuring a 44px titlebar, 52px navigation rail, 238px sidebar, 736px centered composer, and 6 switchable color themes (Obsidian, Daylight, Nord, Ember, Paper, Ink).

---

## 2. Target Design Language: OpenAI Apps SDK UI & Codex Desktop

| Attribute | OpenAI Apps SDK UI / Codex Desktop Standard | Aro Desktop Adaptation |
| :--- | :--- | :--- |
| **Philosophy** | Calm, neutral chrome; the canvas & code are the product. | Low-contrast chrome, single accent (`--theme-primary`), zero decorative gradients. |
| **Grid & Alignment** | Strict 4px layout grid with 28px/32px/36px control heights. | Conforms to `apps/desktop/DESIGN.md` §3.5 spacing tokens. |
| **Hairlines & Borders** | 1px subtle boundary (`border-border/80` or `--ui-stroke-tertiary`). | Replaces thick borders and card-in-card containers with single hairline dividers. |
| **Corner Radius** | Precise role-based radius: 7px for controls/chips, 10px for panels, 14px for overlays. | Unified across all buttons, chips, code cards, and suggestion pills (`rounded-control` / `rounded-panel`). |
| **Elevation** | Flat surfaces within panes; soft, diffuse ambient shadows for floating layers only. | Uses tokenized `--aro-shadow-panel`, `--aro-shadow-composer`, `--aro-shadow-menu`, `shadow-nous`. Zero raw `shadow-md|lg`. |
| **Micro-Interactions** | 100ms smooth hover feedback; instant (0ms) active/press step without scale distortion. | Removed `active:scale-[0.98]` transforms; feedback uses instant background color steps (`--chrome-action-hover`). |
| **Transitions & Motion** | Calm 160ms entrance (`opacity` + `translateY(4px)`); snap 100ms exit. | Mapped to `--aro-dur-fast` (100ms), `--aro-dur-base` (160ms), `--aro-ease-out` / `--aro-ease-standard`. |
| **Reduced Motion** | Clamped to `.001ms !important` across system & app settings. | Enforced via `html[data-motion='reduced']` and `@media (prefers-reduced-motion: reduce)`. |

---

## 3. Surface-by-Surface Audit & Polish Scope

### 3.1 Fresh Chat Intro & Suggestion Chips (`intro.tsx`, `intro.css`)
- **Findings**: Non-Aro fallback rendered `rounded-full`, arbitrary `shadow-(--aro-shadow-e1)`, and `active:scale-[0.98]`. In Aro mode, chips were stripped of enter transitions entirely.
- **Polish**:
  - Unified chip geometry to `rounded-control` (7px radius), clean 1px hairline border in `--ui-stroke-tertiary`, and soft background hover.
  - Removed `active:scale-[0.98]` to eliminate interaction jitter.
  - Restored subtle, staggered 160ms enter animation (`aro-rise` with 4px translation) respecting reduced motion.
  - Aligned prompt suggestion typography and icon sizing (12px / 16px line height).

### 3.2 Tool Execution & Scaffolding (`aro-tool-card.tsx`, `scaffold-row.tsx`, `disclosure-row.tsx`)
- **Findings**: Caret transition in `disclosure-row.tsx` used hardcoded `duration-150`; tool headers had varied background tints.
- **Polish**:
  - Aligned disclosure caret animation with design tokens (`--aro-dur-fast` 100ms / `--aro-dur-mid` 150ms).
  - Ensured tool card header hover states use `--chrome-action-hover` and clean 1px hairline border (`--ui-stroke-tertiary`).
  - Guaranteed tabular number alignment on execution durations and diff metrics.

### 3.3 Code Surfaces & Diff Views (`code-card.tsx`, `diff-lines.tsx`)
- **Findings**: Code cards lacked a framing hairline, making them blend ambiguously into darker palettes.
- **Polish**:
  - Added subtle 1px border (`border border-(--ui-stroke-tertiary)`) to `code-card.tsx` to cleanly define code blocks without card-in-card visual weight.
  - Preserved syntax highlighting contrast and scroll containment (`overscroll-x-contain`).

### 3.4 Status Controls & Task Indicators (`status-row.tsx`, `status-control-row.tsx`)
- **Findings**: Status rows needed consistent hover background tokens across all states.
- **Polish**:
  - Applied `--chrome-action-hover` for active row highlights.
  - Ensured focus ring adheres strictly to `--aro-focus-ring`.

### 3.5 Onboarding Overlay (`onboarding/index.tsx`)
- **Findings**: `onboarding/index.tsx` was flagged by `no-raw-visuals.test.ts` for introducing raw `shadow-lg`.
- **Polish**:
  - Replaced with approved `shadow-nous` overlay token per `DESIGN.md` §4.
  - Passed design system ratchet with 0 violations.

---

## 4. Verification Evidence & Quality Gates

1. **TypeScript Compilation**:
   `npm --prefix apps/desktop run typecheck`  
   *Result*: Clean (exit code 0).
2. **Design System Ratchet**:
   `npm --prefix apps/desktop run test:ui src/components/ui/__tests__/no-raw-visuals.test.ts`  
   *Result*: PASS (exit code 0, zero raw visual regressions).
3. **Component Unit Tests**:
   - `intro.test.tsx` (PASS, 2/2)
   - `status-row.test.tsx` (PASS)
   - `expandable-block.test.tsx` (PASS)
   - `diff-lines.test.tsx` (PASS)
4. **Desktop Build**:
   `node apps/desktop/scripts/build.mjs`  
   *Result*: Production bundle succeeds without warning.

