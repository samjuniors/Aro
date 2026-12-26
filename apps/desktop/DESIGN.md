# OLYQA Desktop Design System

Contract for the Electron desktop app (`apps/desktop`). Read this before adding
a component, overlay, or style. Read [`AGENTS.md`](./AGENTS.md) for
architecture, state, resolver, transport and testing rules; this file owns the
visual and interaction contract only.

**Rule of thumb: one source per concern, tokens over literals, flat over
boxed, motion follows state.** If you reach for a raw color, a one-off shadow,
a bespoke button, or a hardcoded `px-*` on a control, stop: a primitive exists.

The current desktop typography contract uses the **system interface font**
(Segoe UI on Windows, SF on macOS, Geist Sans as the bundled fallback) for
interface, chat, forms, menus, tabs and display headings, and **JetBrains Mono**
for editors, terminals, diffs and code blocks. CSS never repeats a font stack;
it uses the role variables. The
three role stacks are `--aro-font-ui`, `--aro-font-code` and
`--aro-font-display` in `src/aro/tokens.css`. Bundled font faces are declared
once in `src/styles.css`; built-in themes do not download alternate fonts.
User-selected accessibility fonts and imported theme capabilities remain
available. Legacy `--f-*` aliases resolve to these roles.

The approved OLYQA Signature palette remains graphite, satin silver and lime
in dark mode, with porcelain, graphite and olive lime in light mode.
`codex-theme.css` owns these existing values and their semantic aliases;
production pages inherit the selected root palette. Only the development
gallery may deliberately preview a separate `data-theme` on a descendant.

`src/aro/ui.tsx` uses Vercel UI SDK (`@ui-sdk/core` and `@ui-sdk/react`,
currently pinned to `0.1.0-beta.9`) for its menus, selects, modal/alert dialogs,
tooltips, switches, checkboxes, tabs, grouped toggles, progress and separators.
`live.tsx` uses its popover for session selection; the sidebar terminal uses
its tabs while retaining the persistent PTY host. Read the installed SDK
component docs before changing these contracts. Established shared Radix,
cmdk and assistant-ui integrations retain their public contracts and consume
the same OLYQA visual roles. The agent/chat engine is unchanged.

Repo reality (checked against the repo): `src/aro/tokens.css` already has `--aro-radius-*`, `--aro-shadow-panel|menu|composer`, `--aro-focus-ring`, `--aro-dur-*` and `--aro-ease-*`, six themes (obsidian, daylight, nord, ember, paper, ink) and a token vocabulary test (`src/aro/theme-tokens.test.ts`); **never change an existing token value, only add**. `kbd.tsx`, `skeleton.tsx`, `checkbox.tsx`, `field.tsx` and `/aro-design` (`DesignSystemAro.tsx`) already exist: polish, do not rebuild. Where this file says "new" for something that exists, treat it as "polish onto this contract".

Status of this document: v2 (consolidated). It replaces the previous
`DESIGN.md`. Where v2 and the code disagree, fix whichever is wrong, in the
same change, rather than forking a one-off at the call site.

---

## 0. How this document is maintained

- **Principles** (section 2) are durable.
- **Named contracts** (tokens, variants, primitives; sections 3 to 9) are the
  API of the design system. Changing a primitive, token or variant means
  updating its entry here **in the same change**. A stale name is a bug.
- **Founder or product additions mid-phase** never edit this file directly.
  They go into `docs/adr/NNNN-title.md` (template in section 16). The ADR is
  scheduled, then implemented in its own change, then folded into this file.
  Work in progress follows the roadmap in section 15 and does not deviate.
- **Token values live in `src/aro/tokens.css` and are authoritative.** Numbers
  in this file marked *(default)* are the shipped starting values. Changing a
  number changes it everywhere; that is the intended way to restyle the app.

---

## 1. Look and feel

OLYQA is a **calm, dense, keyboard-first workbench for talking to agents**, dark-first, using the approved OLYQA Signature palette and the three typography roles above. The
conversation is the product; chrome should recede.

| Quality | Meaning in practice |
| --- | --- |
| **Calm** | Low contrast chrome, one accent, no decorative gradients, no sparkle icons. Color is reserved for state and the single primary action per view. |
| **Flat** | Structure from whitespace and one hairline. Elevation only for things that float. |
| **Precise** | Everything on a 4px grid, one radius per role, optical alignment of icons to the first text line. |
| **Fast** | Feedback in the current frame. Motion is short, functional, and never delays state. |
| **Quiet confidence** | Neutral surfaces, tight type, tabular numbers, no shouting (bold used sparingly). |
| **Keyboard-first** | Every action reachable by keyboard; focus always visible; shortcuts shown where hover teaches them. |

### Benchmarks: what we take, what we fix

| Product | Take | Avoid / improve |
| --- | --- | --- |
| **Linear** | Density, crisp 1px hairlines, instant hover, command palette as primary navigation, subtle status color | Dense does not mean cramped: keep 32px default control height and 4px steps. Avoid low-contrast disabled text that fails AA. |
| **Raycast** | Menu and list feel: single-line rows, keyboard hints right-aligned, strong selected row, tiny exit animation | Their heavy glow and gradients; we stay flat. |
| **OpenAI Codex app** | The category reference: diff-first review, parallel task threads, native feel | Cloud-verbose, heavy footprint; we stay light and local-first |
| **Cursor / Zed** | Dev-tool flat panes, glass sidebar, panes that read as working context, diff-friendly mono | Panels that all look identical; we differentiate Pane vs Surface vs Menu by role. |
| **Arc** | Friendly rounded controls, tasteful sidebar translucency | Playful color overload and pill everything; pills only for dots, avatars, counts, switch thumbs. |
| **Claude / ChatGPT desktop** | Transcript typography, readable measure, calm composer | Cluttered composer toolbars; we use `FanMenu` for rarely touched toggles. |
| **Notion / Things** | Empty states with one clear action, generous whitespace | Heavy iconography in lists. |

Every new component is compared against the closest benchmark in the PR
description (one sentence: "matches X on Y, deliberately differs on Z").

---

## 2. Principles

### Setup and return

The Windows installer, onboarding and the default workspace theme use OLYQA's
open-fold mark and evergreen accent. The tagline is “Think it through. Make it
real.” The 600 × 480 installer groups the location disclosure and primary
action below the wordmark. Its extraction progress comes from NSIS and shares
a centered column with the status label. The installer offers System, Light
and Dark. System reads the Windows app appearance, and the selected mode
seeds OLYQA's first launch when there is no saved desktop preference. The compact 600 × 530 welcome frame
keeps sign-in and API key setup close to the welcome copy. Forms grow in flow
so extra fields and errors can scroll into view. Setup uses the active theme's
canvas, controls and text colors. Configured and deferred launches enter the
workspace directly. Account providers have equal visual weight.

The OLYQA app uses one Codex shell in `src/aro/codex-shell.css` for its desktop geometry:
a 44px titlebar, 52px app rail, and a 736px composer. The session sidebar
remains resizable; the reference layout uses 238px.
`CodexNavigation` owns the rail and window toolbar; every item opens a real
OLYQA destination. Other
themes change colors while retaining this shell, navigation and typography.

The OLYQA composer (`src/aro/composer.css`, `data-aro-composer-layout="compose"`)
opens with one sentence: "OLYQA will work in <project> on <branch> and <approval
phrase>". Each underlined part is that control's menu, and the phrase takes the
approval mode's color. Below it are the editor, then `+ / @` on the left, and on
the right Thinking (Quick / Balanced / Deep, sending low / medium / high effort),
the model chip and an icon-only Send key. Thinking off, Max and Fast sit behind
the "…" next to Thinking. The model chip opens a short list (current, recent and
starred models, each with a plain job label) with search over every connected
model. The full catalog is one step away under "All providers and models". In a
fresh chat the card sits under the greeting and docks to the bottom once the
first message starts the session. Composer icons are drawn inline for OLYQA, not
taken from the shared icon set.
`data-aro-shell="codex"` selects structure; `data-theme` selects the palette.
Native caption contrast follows the
rendered OLYQA palette even when the underlying host skin has another mode.
`src/aro/codex-conversation.css` carries the same canvas, text measure, and
composer treatment through active chats and workspace panels. Every palette uses
compact user bubbles and the same unadorned assistant transcript. Workspace tabs
align with the 52px session header.
Panel entry is brief and respects both system and app reduced-motion settings.
`codex-surfaces.css` adds the canonical interface text face, compact profile menu,
working File/Edit/View/Help menus, full-page Settings shell, and responsive
workspace tool grid. Settings has a 238px navigation column and a 728px reading
measure. Chat scroll ports always span their pane; a narrow pane puts the
pinned summary above the transcript rather than squeezing its text column.
Native glass remains controlled by Appearance; the sidebar and titlebar let
that material show while the chat canvas keeps an opaque reading surface.
Below 1100px, opening workspace tools temporarily folds the session sidebar
and caps the tools at half the available width. Closing tools or widening the
window restores the previous sidebar and width; a manual divider resize wins.
At compact chat widths, approval becomes an icon with its full accessible label
and tooltip, preserving space for attachments, model, voice, and send controls.
Workspace expansion uses the native top layer so pane containment cannot clip
it. The tool remains mounted with its input and session state intact; Escape
restores the same tool to its original column.
Codex honors Light, Dark and System modes through the existing appearance
provider. Its surface roles and explicit light/dark seed palettes repaint the
whole shell together. Root rem sizing remains 16px; chat and menu text use
their own 13px roles. Assistant actions align beneath the reply's left edge.
F11 and View's fullscreen command use the existing native window-control IPC.
See `LIVE-PARITY-AUDIT.md` for current live coverage and remaining gaps.

1. **Flat, not boxed.** No card-in-card, no divider borders inside a panel.
   Group with whitespace and at most one hairline.
2. **Borderless elevation for floating layers.** Floating panels use the role
   shadow plus the layer hairline, not framed boxes.
3. **One primitive per concern.** One `Button`, one `SearchField`, one
   `Loader`, one `ErrorState`. Migrate onto them; do not fork.
4. **Tokens, not literals.** Reference CSS vars. Never raw hex, rgba, px
   radii, shadows, z-indexes or arbitrary spacing in components.
5. **Style lives in the primitive.** Variants and sizes own padding, radius,
   color, chrome. Call sites pass `variant` / `size`, never `className`
   overrides that re-specify them.
6. **Intent before automation.** Surface useful actions and previews; never
   open panes, move focus, or navigate because a background event happened.
7. **Immediate feedback.** Direct manipulation paints first; persistence
   reconciles after and rolls back visibly on failure.
8. **Motion follows state, never delays it.** Selection, drag, cancel and
   pressed feedback paint in the current frame.
9. **Accessible by construction.** Contrast, focus, roles, reduced motion and
   hit areas are properties of primitives, not of call sites.
10. **Scalable by role.** A surface has exactly one role; the role decides
    radius, elevation and hairline.

---

## 3. Tokens

All tokens live in `src/aro/tokens.css` (OLYQA-owned, `--aro-*`) and
`src/aro/host-theme.css` (theme bridge). Legacy `nous` / `Hermes` names
(`shadow-nous`, `--stroke-nous`) are upstream; do not rename them
opportunistically, add new tokens as `--aro-*` and point legacy ones at them.

### 3.1 Radius (by role)

| Token | Default | Role |
| --- | --- | --- |
| `--aro-radius-control` | 7px | Control |
| `--aro-radius-panel` | 10px | Surface, Pane, Menu |
| `--aro-radius-overlay` | 14px | Overlay |
| `--aro-radius-detail` | 4px | Inline marks inside text or rows: kbd, code chips, tags, scroll thumbs |
| `--aro-radius-pill` | 9999px | Dots, counts, switch thumbs, avatars (`50%` for true circles) |

Every CSS `border-*radius` must be a `var(--aro-radius-*)` (or `0`, `%`,
`inherit`); `no-raw-visuals.test.ts` fails on a bare length outside `tokens.css`.

Tailwind classes after the theme reset: `rounded-control`, `rounded-panel`,
`rounded-overlay`. Never `rounded-sm|md|lg|xl|2xl` or `rounded-[Npx]`
(`--radius-scalar: 0.2` makes them 2 to 5px, a different shape language).
`rounded-full` only for dots, avatars, count badges, switch thumbs.

**Concentric rule:** inner radius = outer radius minus padding between them,
never below `--aro-radius-control`. Never put a larger radius inside a smaller
one.

### 3.2 Elevation

| Token | Role | Notes |
| --- | --- | --- |
| none | Control, Surface | Flat. |
| `--aro-shadow-panel` | Pane | Soft, wide, low opacity. |
| `--aro-shadow-composer` | Composer | Pane shadow plus slightly stronger lift. |
| `--aro-shadow-menu` | Menu | Tight contact shadow plus short ambient. |
| `shadow-nous` | Overlay | Downward-weighted, layered contact to ambient falloff. |

No `shadow-[…]`, no raw `shadow-sm|md|lg|xl`. Menus and `Button floating`
migrate to `--aro-shadow-menu` (this supersedes any `shadow-md` mention).

### 3.3 Hairlines

| Token | Use |
| --- | --- |
| `--ui-stroke-tertiary` | Default in-pane divider and every bordered Surface (tables, fences, callouts, attachments, widgets) |
| `--stroke-nous` | Every floating layer (Menu, Overlay), pairs with the role shadow |
| `--ui-stroke-primary…quaternary` | Strength ladder, descending; primary/secondary are for emphasis states only, not default chrome |

One hairline per layer. Menus migrate off `--ui-stroke-secondary`.
`outline` controls use a 1px **inset ring** in `--ui-stroke-tertiary`.

### 3.4 Color roles

Components reference roles, never theme colors directly.

| Role token | Use |
| --- | --- |
| `--ui-text-primary / -secondary / -tertiary` | Text hierarchy. Tertiary is metadata only and must still meet 4.5:1 on its surface. |
| `--ui-bg-quaternary` | Soft control fill (secondary button) |
| `--ui-widget-surface-background` | Inline chat widgets |
| `--chrome-action-hover` | Hover fill for quiet controls |
| `--theme-primary`, `--ui-accent` | Brand and the one primary action |
| `--aro-focus-ring` | Focus ring (the only focus style) |
| `--aro-status-success / -warn / -danger / -info` *(new)* | Status foreground. Tinted fills are `color-mix(in oklab, var(--aro-status-x) 12%, transparent)`, never a separate raw color. |

Rules:
- Destructive red is reserved for explicit failures and destructive actions.
  Neutral notices for missing reads or ambiguous exit codes.
- One accent. A view shows at most one `default` (primary) button.
- Contrast: text 4.5:1, large text and UI boundaries 3:1, in all six OLYQA themes and
  glass on and off. Disabled state is exempt but must remain legible (at least
  3:1 for labels) and must not rely on opacity alone.
- Never hardcode `border-gray-*`, `bg-white`, `text-black`. Sanctioned
  literals: `BrandMark` tiles only.

### 3.5 Spacing

4px scale, Tailwind steps `1, 2, 3, 4, 6, 8` (4 to 32px). No arbitrary
`p|m|gap|space-*-[…]`. Control padding comes from `Button` / `controlVariants`
sizes only. Page gutters from `PAGE_INSET_X` / `PAGE_INSET_NEG_X`.

### 3.6 Typography

Use the existing scale; no `text-[Npx]`. Weights: regular, medium, semibold
only. The ladder lives in `src/aro/tokens.css` (values below mirror it; the
CSS is authoritative). Every CSS `font-size` must be `var(--aro-text-*)`;
`no-raw-visuals.test.ts` fails on a raw px/rem/em literal anywhere except
`tokens.css` (escape hatch: `design-allow: <reason>` on the line).

| Token | Size / line height | Use |
| --- | --- | --- |
| `--aro-text-2xs` | 11 / 14 | Key hints and count badges only |
| `--aro-text-xs` | 12 / 18 | Secondary text, metadata, tips, kbd |
| `--aro-text-sm` | 13 / 20 | Default UI text, rows, menus |
| `--aro-text-md` | 14 / 21 | Emphasised UI text, chat base |
| `--aro-text-lg` | 16 / 24 | Section headings, dialog titles |
| `--aro-text-xl` | 18 / 24 | Page headings |
| `--aro-text-2xl` / `-3xl` | 24 / 32, 28 / 36 | Hero and onboarding headings |
| `--aro-text-mono` | 12.5 / 18 | Logs, code, diffs |

Tailwind utilities: `text-aro-xs|sm|md|lg|xl|mono` set the size and
its paired line height, and the stock `text-xs … text-3xl` names map onto the
same ladder; add `leading-*` only to override it. Every new radius, text or shadow theme key must also
be added to the `extendTailwindMerge` theme in `src/lib/utils.ts`, otherwise
`cn()` mis-merges it (a size class next to a color class silently disappears).

Labels are sentence case in the UI face: no uppercase, no letter-spacing, no
monospace. Monospace is for things you could paste into an editor or terminal
(code, diffs, logs, commands, hashes); branch and file names, badges, counts and
menu rows use the UI face.

Numbers that change (counts, timers, diffs) use `tabular-nums`. Chat text size
is governed by *Chat typography* (section 10) and the UI Scale zoom; do not
multiply global tokens or nest CSS zoom.

### 3.7 Motion (Phase 14 motion scale & distance tokens in `tokens.css`, with strict reduced-motion clamping)

| Token | Default | Use |
| --- | --- | --- |
| `--aro-dur-instant` | 0ms | State that must not animate (selection, pressed) |
| `--aro-dur-fast` | 100ms | Hover, focus, control state, exit transitions |
| `--aro-dur-mid` | 150ms | Dropdowns, popover exit, disclosure toggles |
| `--aro-dur-base` | 160ms | Menus, popovers, default UI transitions, tab switch |
| `--aro-dur-slow` | 220ms | Modals, dialogs, card entrance |
| `--aro-dur-panel` | 260ms | Workspace drawers, side pane collapse/expand |
| `--aro-dur-hero` | 450ms | Mode switches, boot sequences, theme shifts |
| `--aro-dur-ambient` | 2200ms | Subtle idle pulse loops |
| `--aro-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default UI transitions |
| `--aro-ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Enter / settle |
| `--aro-ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Exit |
| `--aro-ease-out-quint` | `cubic-bezier(0.22, 1, 0.36, 1)` | Signature OLYQA curve (gentle landing) |
| `--aro-ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Dialog and popover organic entry |
| `--aro-dist-xs` | 2px | Micro-press, button depression |
| `--aro-dist-sm` | 4px | Tooltips, menu drop, inline disclosure |
| `--aro-dist-md` | 8px | Cards, hunk review banners, toasts |
| `--aro-dist-lg` | 16px | Modal entry, alert promotion |
| `--aro-dist-xl` | 28px | Side panel sheets, task drawer slide-ins |

Rules:
- Animate only `transform` and `opacity` for layout/spatial movement. Never animate layout properties (`width`, `height`, `margin`, `padding`, `top`, `left`).
- Named properties only. Never `transition-all`.
- Enter is longer than exit (exit is `--aro-dur-fast` or `--aro-dur-mid`).
- Micro-press responds in the current frame (0ms `active` depression).
- Strict reduced-motion parity: both `html[data-motion='reduced']` and `@media (prefers-reduced-motion: reduce)` clamp all durations to `.001ms !important`, set `animation-iteration-count: 1 !important`, and set `scroll-behavior: auto !important`.
- No backdrop-filter blur repaints or animated box-shadow on large surfaces during movement.
- Hot interactions (drag, resize, streaming scroll) use transform/opacity only and coalesce pointer work per frame.

### 3.8 Z ladder

Use only the ladder in `styles.css`: `--z-pane-overlay`, `--z-floating-widget`,
`--z-modal-backdrop`, `--z-modal`, `--z-modal-nested-backdrop`, `--z-modal-nested`,
`--z-modal-popover`, `--z-over-modal`, `--z-over-modal-content`,
`--z-switcher-backdrop`, `--z-switcher`, then the boot chain `--z-connecting`
to `--z-onboarding` to `--z-setup` to `--z-crash`. Plain `z-10` / `z-20` only
for stacking within one component. No `z-[…]`.

---

## 4. Roles, not values (shape, elevation, hairline)

Every visible surface has exactly one role. The role decides radius,
elevation and hairline. **Call sites never choose any of the three.**

| Role | Examples | Radius | Elevation | Hairline |
| --- | --- | --- | --- | --- |
| **Control** | `Button` (boxed), icon buttons, `Input`, `Textarea`, `SelectTrigger`, `Badge`, tabs, `Tip` bubble | control | none | none (`outline` = inset ring tertiary) |
| **Surface** | inline widgets (`WIDGET_SHELL_CLASS`), status card, user bubble, transcript tables / fences / callouts / attachments | panel | none | tertiary, or none where the fill carries it |
| **Pane** | shell panes, sidebar, context panes, composer | panel | panel (composer: composer) | none |
| **Menu** | `DropdownMenu`, `Select` list, `PopoverContent variant="menu"`, cmdk pickers, `floating` Button | panel | menu | `--stroke-nous` |
| **Overlay** | `Dialog`, route `OverlayView`, onboarding / boot / update, notifications, floating approvals | overlay | `shadow-nous` | `--stroke-nous` |

Rules:
1. **Boxed controls share one radius.** Every `Button` variant that paints a
   box (`default`, `destructive`, `secondary`, `outline`, `floating`) and every
   icon button uses control radius. Boxless variants (`text`, `textStrong`,
   `link`, `inline`, `grip`) have no radius because they have no box. (This
   supersedes any earlier statement that text buttons are "square".)
2. **Concentric nesting**, never same-role boxes nested.
3. **Elevation only from the role table.** Surfaces inside a pane have no
   shadow.
4. **Adjacent controls share a size.** One row, one `size`.
5. **One state language.** Hover `--chrome-action-hover`, focus
   `--aro-focus-ring`, pressed and disabled owned by the primitive.
6. **Embedded third-party chrome** (terminal, editor, webview, markdown
   renderers) keeps its interior but is clipped to the owning pane's radius
   and adds no shadow or outer border.
7. **Sanctioned exceptions:** `BrandMark` tiles, generated brand assets,
   tokenized dashed drag targets. Anything else needs an inline
   `design-allow: <reason>` comment a reviewer can accept or reject.

---

## 5. Interaction states (all primitives)

Desktop refinement: sidebar selection uses the neutral hover surface and medium
weight; primary navigation does not add an accent rail or colored glow. The new
chat action uses a flat raised surface. Navigation and session rows share the
36px row token, 12px leading inset, control radius, and non-shrinking icons.
Section labels use sentence case and secondary hierarchy. Trailing row actions
have 24px targets and remain visible for touch or keyboard focus. Sidebar insets
and its dividing hairline use logical directions for RTL.

Search fields remain legible when empty; focus adds the shared underline.
Loading buttons keep their accessible action name and stable dimensions while
showing a spinner. Decorative line icons are hidden from assistive technology;
explicitly named icons remain exposed.

OLYQA buttons use 24/28/32/40px size steps and the control radius at every size.
Controls respond through color in 100ms with immediate press feedback; pressing
does not translate the target. Floating menus enter directionally in 160ms and
exit in 100ms without scale bounce. All durations resolve through existing
motion tokens and respect reduced motion.

Every interactive primitive implements and the gallery shows:

`rest, hover, focus-visible, pressed, selected/on, disabled, loading (where
async), error (inputs)`.

- Focus: `--aro-focus-ring` via `:focus-visible` only; never removed, never
  re-styled at call sites. Ring must not be clipped by `overflow: hidden`
  parents (use outline-offset or inset ring variants where clipped).
- Hit area: at least 24x24 CSS px for any control (icon-xs may visually be
  smaller but extends its hit area); 32px preferred in toolbars.
- Disabled: `aria-disabled` / `disabled`, no hover, `cursor-default`.
- Loading: replace the label glyph with the shared inline spinner (`Loader2` with
  `animate-spin`, the one `Button`'s `loading` state renders) at the same size;
  width must not jump (reserve width).
- Pressed: instant (0ms) background step, no scale transform on text buttons.
- `cursor-pointer` set in the primitive, never at call sites.
- All trigger buttons are `type="button"`.

---

## 6. Components (the usable kit)

Home: OLYQA-owned kit in `src/aro/ui.tsx`; shared primitives in
`src/components/ui/*`. **New = not yet in the codebase; build it. Existing =
polish onto this contract without changing its public props.**

### 6.1 Buttons: one component (`button.tsx`)

- **Variants:** `default` (primary), `destructive`, `secondary` (soft fill,
  the default non-primary look), `outline` (transparent + 1px inset ring),
  `ghost`, `floating` (loose control: opaque popover fill + menu shadow, hover
  lifts the glyph only), `link`, `text` (boxless quiet inline), `textStrong`
  (bold underlined inline), `grip` (fill-free drawer handle).
- **Sizes:** `default`, `xs`, `sm`, `lg`, `inline` (flush zero box), `micro`
  (status-stack, table footers), icon family `icon`, `icon-xs`, `icon-sm`,
  `icon-lg`, `icon-titlebar`, and `grip` (48x16 hit area).
- Padding plus line-height size text buttons; target heights *(default)*:
  xs 24, sm 28, default 32, lg 36. Icons inherit `size-3.5` (`size-3` at `xs`);
  do not re-set icon size.
- Call sites never pass `h-*`, `px-*`, `py-*`, icon-size or radius overrides.
- Polymorph with `asChild`.

### 6.2 Tooltips (`Tip`)

Only where hover teaches something new. Tip unlabeled chrome, keybind labels,
truncated paths, ownership chips, unlabeled icon grids. Do **not** tip menu
triggers, close X buttons, or controls whose label already says it. Keep
`aria-label` always. Never native `title=` on buttons (test enforces).
Placement by intent: `control` above (default), `toolbar` below, `row` right,
`left-rail` / `right-rail` inward; Radix flips and shifts; short labels size to
content, descriptions wrap within 24rem. Keybind hints via `TipKeybindLabel` /
`useKeybindHint`, never hardcoded combos. Bubble radius 0.25rem (a sanctioned
Control-role exception; migrate to control radius only via ADR).

### 6.3 Form controls

- `controlVariants` (`control.ts`) is the one shape for `Input`, `Textarea`,
  `SelectTrigger`; new text-entry controls compose it. Error state = inset ring
  in `--aro-status-danger` plus message text below, not a red box.
- `SearchField`: borderless, underline-on-focus, auto-width; the only search
  input; hidden when the list is empty.
- `SegmentedControl`: small mutually exclusive sets (replaces radio piles and
  pill rows). Selected thumb slides with `--aro-dur-base` / `--aro-ease-out`.
- Tabs (`PaneTab`, `TextTab`, work-panel tabs) share one look: 13px regular,
  neutral `--aro-active` fill when selected, no underline, border or shadow.
  The side panel has one strip, `WorkspaceTabStrip` (`src/aro/tabs.css`):
  sections and open pages sit in it together, and opening a page never hides
  the section tabs or changes the panel's width.
- Settings rows are `ListRow`: label and hint left, control right (`w-60` for
  fields). Groups (`SettingsGroup`) are flat, separated by hairlines; no card
  around a list of settings. Dashed or tinted boxes are for empty states and
  warnings only.
- `Switch` (`size="xs"`): bare with `aria-label`, no bordered wrapper.
- `ComboboxInput`: typed fields with suggestions; never `<input list>` +
  `<datalist>`.
- `FanMenu`: one hub control fanning sibling toggles (`vertical`,
  `horizontal`, `arc`); discs are `floating` off / `default` on.
- Existing, polish onto the contract: `Checkbox`, `Kbd` (keycap chip: control
  radius, `--aro-text-xs`, no border). **New:** `FieldMessage` (helper/error text).

### 6.4 Menus and pickers

`DropdownMenu`, `Select`, `PopoverContent variant="menu"` +
`Command variant="menu"` all paint through `src/components/ui/menu.ts` (Menu
role). Rows: single line, ellipsized, 28px target, icon column fixed, trailing
`Kbd`. Selected row uses `--chrome-action-hover` stronger step plus check
glyph; keyboard highlight and hover are the same visual. Enter animation
`--aro-dur-base` opacity + 2px translate; exit `--aro-dur-fast`.
Roles: `role="menu"` / `menuitem`.

### 6.5 Overlays and dialogs

`Dialog`, `OverlayView`, `ConfirmDialog`. Overlay role. Esc closes (except
install/onboarding/destructive-confirm which state it explicitly). `ConfirmDialog`
opens focused on Confirm, owns pending to done to close and the inline error;
one `secondaryAction` slot. Never `window.confirm`. Close is an x icon with
`aria-label`, not the word "Close". Focus trapped, restored to the trigger on
close. Backdrop blur is the shared default (`blurBackdrop={false}` only for
the sudo dialog).

### 6.6 Navigation and layout

`OverlaySplitLayout` with `OverlaySidebar` / `OverlayMain`; `OverlayNav`
(labels navigate, `DisclosureCaret` toggles); tabs (Control role, tab
semantics); panel titlebars (drag region on empty space, tabs/actions
no-drag, reserved native-control space). `ListRow` for label/description/action
rows: flat, flush-left, no dividers unless genuinely needed (single tertiary
hairline).

### 6.7 Feedback and states

The browser pane's scoped capsule controls and page-tools behavior follow
[ADR0027](../../docs/adr/0027-browser-panel-adaptation.md). Navigation, annotation
and address share the browser geometry; page tools reuse the standard menu,
focus and motion primitives. Viewport presets describe maximum-width layouts.
Live reference fidelity remains unverified.

- Two loaders, by role. **Inline action spinner** (a button, row or chip that is busy):
  `Loader2` with `animate-spin`, as `Button loading` renders it; set it through the
  primitive, not per call site. **Page or panel loader** (a surface whose content is
  loading, 16 to 64px): `Loader`, the animated math/ascii curve. Never the text
  "Loading…", and never `Loader` at button size.
- Status motion, by role ([ADR0039](../../docs/adr/0039-agent-status-indicators.md)).
  **Task status** (a row, tab or job card): `TaskStatusDot` with a tone from
  `taskTone()` in `src/aro/agent-status.ts`. Colour names the state, filled vs
  hollow says producing vs quiet, and only `running`, `needs` and `background`
  animate. Always pass `label`: it is the hover title and accessible name.
  **Agent activity** (the chat tail): `AgentPhaseGlyph` with a phase from
  `contentPhase()` / `agentPhase()`. Decorative; the row beside it carries the
  words. Each phase has its own static pattern, so it reads with motion off.
- `Skeleton` (exists, polish): flat `--ui-bg-quaternary` block, control or panel
  radius per role, opacity pulse (not shimmer gradient) at 1.2s, disabled under
  reduced motion. Use only where layout is known; otherwise `Loader`.
- `ErrorState` + canonical `ErrorIcon` (no bg chip); nodes for title and
  description so Radix a11y flows through.
- `EmptyState` (plain page bodies), `PanelEmpty` (overlay master/detail with
  icon and one action). One clear action, one sentence; no third hand-rolled
  empty.
- `LogView`: no bg, hairline, tight padding, small mono.
- `Badge`: `default`, `muted`, `warn`, `destructive`, `outline`, `solid`;
  sizes `default`, `xs`, `overlay`.
- `CardStack` (toasts, approvals) and `StatusRow` / `StatusDismissButton` /
  `StatusControlRow` / `StatusPendingIcon` keep their documented geometry and
  timing (section 9).

### 6.8 Brand and icons

`BrandMark` for hero/brand moments only (theme-aware fixed tile). Icons:
one outline set, **Phosphor**, reached through `src/lib/icons.ts` (components)
or `<Codicon name>` (names shared with tools and plugins). ESLint rejects
a direct `@phosphor-icons/react` import. Never import a second
set, never mix filled and outline glyphs in one control group, no sparkle/star decoration. Icons align optically to the first
text line.

---

## 7. Surfaces: glass, density, theming

- Glass defaults to **29% Tint, Sidebar only**, fade zero, both appearances;
  `apps/shared/src/translucency.ts` owns defaults. Saved user settings always
  win.
- Every primitive must read correctly in **all six OLYQA themes, glass on and off**.
  Opaque text surfaces never sit directly on translucent fills without a
  readable backing.
- Theme colors come from the active theme through `host-theme.css`; components
  never read theme colors directly.
- Density: one density (comfortable-compact). Do not add a density switch
  without an ADR.

---

## 8. Layout principles

- Chat is the home surface; panes (preview, files, review, terminal) are
  working context attached to the task; route overlays are short tasks that
  return to the previous route; pages are durable destinations.
- Readable measure for transcript text; page gutters from `PAGE_INSET_X`.
- Whitespace groups; one hairline separates; never nested rounded boxes.
- Edge actions live near their edge; forgiving geometry beats pixel-perfect
  triggers.
- Expensive stateful surfaces stay mounted when hidden (visibility is not
  lifecycle).
- Navigation preserves context: a background finish, tool result or refresh may
  update badges and caches but must not replace the foreground transcript or
  steal focus.

---

## 9. Behavior contracts carried forward (do not regress)

These are behavior, not styling. The design-system work must not alter them:

- Queued cards (`CardStack`): single 96%-scale silhouette 7px above the front,
  220ms promotion, 180ms upward clearance, no rotation or lateral throw on
  button/keyboard decisions, gestures never grant approval, departing cards
  are inert, one persistent transcript-level host owns approvals.
- Tooltip timing and placement (section 6.2).
- Sticky user messages clip covered scrolling content; wrappers unpainted,
  only the rounded bubble owns a fill.
- Composer: status groups collapsed except todos, ridge toggle persists per
  conversation, popped-out composer focus rules, dictation pins recipient.
- Status stack: stationary rounded card, bounded inner scroll, outer
  `overscroll-behavior-y: contain`, nested `auto`.
- Window layout: Minimize to tray, window glass defaults, titlebar clusters
  (`TITLEBAR_FIXED_TOOLS`).
- Keyboard: focus owns keys; one cancel gesture does one thing; cancellation is
  synchronous in the UI.

---

## 10. Chat typography

Appearance has **UI Scale** (whole-window zoom, 90% default) and **Chat Text
Size** (desktop-local multiplier, 110% default) for conversation text and the
composer editor (including floating and inline-edit composers). It does not
resize sidebar, settings, toolbars, media or pane geometry. Conversation size
and line-height tokens derive inside the transcript/editor from root base
tokens; never multiply global tokens or nest CSS zoom.

---

## 11. i18n and state

- Every user-facing string goes through `useI18n()`. A per-file ratchet (`src/i18n/__tests__/no-literal-ui-strings.test.ts`, baseline JSON beside it) fails when a `.tsx` file gains a static capitalised `aria-label|placeholder|title|alt|label` attribute or JSX text node; lower the baseline with `UPDATE_RATCHET=1 npx vitest run no-literal-ui-strings`; exempt a line with `i18n-allow: <reason>`. No literals in JSX.
  Update **all** registered locales together (`fr`, `de`, `es` are complete
  `Translations`; `ar`, `ru` overlay via `defineLocale()`; Arabic source in
  `src/i18n/ar_<topic>.ts`). Layout must survive RTL and 40% longer strings:
  use logical properties (`ms-*`, `ps-*`, `start`/`end`), never fixed widths on
  labels.
- State: shared state in small **nanostores**; render with `useStore`;
  non-render reads use `$atom.get()`; colocated action modules; persistence
  beside the owning atom. Design-system primitives are **stateless/presentational**
  and take props; they do not import feature stores.
- Public props use `interface` and extend React primitives
  (`React.ComponentProps<'button'>`, `Omit<…>`).

---

## 12. Accessibility baseline

- WCAG 2.2 AA for text and UI contrast in all four theme modes.
- Visible `:focus-visible` ring everywhere; logical tab order; no keyboard traps
  except modals (focus trapped, restored).
- Roles and names: menus, tabs, dialogs, switches, segmented controls expose
  correct roles, `aria-selected` / `aria-checked` / `aria-expanded`; every
  icon-only control has `aria-label`.
- `prefers-reduced-motion` honored globally; `prefers-contrast: more`
  strengthens hairlines one step.
- Status never conveyed by color alone (icon or text accompanies it).
- Target size at least 24x24.

---

## 13. Enforcement

`src/components/ui/__tests__/no-raw-visuals.test.ts` (modeled on
`no-native-title.test.ts`) scans `src/**/*.{ts,tsx,css}`, excluding
`src/styles.css`, `src/aro/tokens.css`, `src/aro/host-theme.css`,
`brand-mark.tsx` and generated assets, and fails on:

- `rounded-[…]` (and `rounded-(sm|md|lg|xl|2xl|3xl)` after the theme reset)
- `shadow-[…]` and raw `shadow-(sm|md|lg|xl|2xl)`
- hex, `rgb(a)(`, `hsl(a)(` literals in `.ts` / `.tsx`
- `bg-white`, `text-black`, `border-(gray|slate|zinc|neutral)-*`
- `z-[…]`, `transition-all`, raw `duration-75|100|120|150|200|300|500` (use `duration-aro-*`)
- arbitrary `p|m|gap|space-*` values and `text-[Npx]`

Existing violations are grandfathered by a **ratchet**
(`no-raw-visuals.baseline.json`, per-file counts): the test fails if a count
rises, a clean file gains a hit, or a count drops without the baseline being
lowered in the same change. The baseline only shrinks. A line with
`design-allow: <reason>` is not counted.

**Make the wrong thing impossible** (land **last**, after migration):

```css
@theme {
  --radius-*: initial;
  --radius-control: var(--aro-radius-control);
  --radius-panel: var(--aro-radius-panel);
  --radius-overlay: var(--aro-radius-overlay);
}
```

A removed class such as `rounded-md` emits nothing and silently renders
square, which is why the reset is last and the test catches stragglers first.

`node scripts/design/codemod.mjs <radius|type|all> [--write]` re-applies the
migrations (legacy and arbitrary radii to role classes, hand-picked text sizes
to `text-aro-*`). It is idempotent; use it instead of hand-resolving a patch
conflict. The ratchet is per file and tight: raise nothing, and lower the
baseline in the same change with `UPDATE_RATCHET=1 npx vitest run no-raw-visuals`.

Additional gates for this phase: typecheck, lint, existing unit tests, the
no-native-title test, and the visual gallery check (section 14).

---

## 14. Visual gate: the gallery

The gallery is the **existing `/aro-design` route** (self-themed wrapper, fixtures only), extended so it renders every primitive in every role, variant,
size and state, in all six OLYQA themes, glass on and off, LTR and RTL, normal and
reduced motion. It reads no backend and no feature store (fixtures only).

- Screenshot before and after each migration step; a primitive that looks
  different from its role siblings is a bug.
- Each component entry shows: anatomy, variants x sizes grid, all states,
  long-text and truncation case, keyboard path, and its role.
- The gallery is excluded from production bundles.

---

## 14.1 Motion language & frame-rate budget (Phase 14)

**Authority**: `src/aro/tokens.css`, `docs/brand/BRAND.md`

Motion in OLYQA explains state, creates spatial continuity, and confirms intent — it is never decorative indulgence.

### Performance & Frame Budget:
1. **Compositor Only**: Spatial and entrance animations animate `transform` and `opacity` exclusively. Never animate layout properties (`width`, `height`, `margin`, `padding`, `top`, `left`, `border-width`).
2. **Paint Budget**: No animated `box-shadow` or `filter: blur()` across large surfaces. Static backdrop filters remain stationary during panel transitions.
3. **Target Frame Rate**: Sustained 60fps (120fps on ProMotion displays). Total JS frame duration during animations must stay `< 8ms`.

### Motion Rules by Interaction Type:
- **Enters**: Small directional translation (`--aro-dist-sm` to `--aro-dist-md`) paired with opacity fade. Timing: `--aro-dur-base` (160ms) to `--aro-dur-slow` (220ms), easing: `--aro-ease-out-quint` or `--aro-ease-out`.
- **Exits**: Snap exit (`--aro-dur-fast` 100ms or `--aro-dur-mid` 150ms), easing: `--aro-ease-in`. Exits are always 30% faster than enters.
- **Micro-Interactions**: Hover feedback paints within `--aro-dur-fast` (100ms). Active/pressed state paints instantly (0ms) on pointerdown.
- **Drawers & Sheets**: Sliding side panels animate via `translateX` across `--aro-dist-xl` (28px) over `--aro-dur-panel` (260ms).

### When NOT to Animate (Hard Invariants):
1. **Critical Safety Approvals**: YOLO gates, bash command approvals, and destructive confirmation modals render instantaneously (0ms). Safety decisions must never be delayed by decorative motion.
2. **Rapid Typing & Streaming**: No animation on composer typing, caret repositioning, or high-throughput text streaming reflow.
3. **Input Blocking**: No animation may delay focus acquisition, pointer hit-testing, or keyboard shortcuts.
4. **Battery / Low Power**: Ambient canvas layers (starfield/particles) are disabled on battery, weak GPU, or reduced motion via `conductor.ambient.stars`.

### Reduced-Motion Parity:
When either `html[data-motion='reduced']` or `@media (prefers-reduced-motion: reduce)` is active:
- All animation and transition durations clamp to `.001ms !important`.
- `animation-iteration-count: 1 !important` and `scroll-behavior: auto !important`.
- Zero spatial translations or clearance steps; all state changes convey full information instantaneously.

---

## 15. Roadmap for phase 1 (do not deviate)

| Step | Deliverable | Gate |
| --- | --- | --- |
| 0 | Audit (commands below), distinct-value counts, value-to-role map in the PR description | Counts reported |
| 1 | Land `no-raw-visuals` test plus baseline | Test green, baseline recorded |
| 2 | Tokens: add `--aro-text-*`, `--aro-dur-*`, `--aro-ease-*`, `--aro-status-*`; point legacy at `--aro-*` | Gallery token page |
| 3 | Primitives: `button`, `control`, `menu`, `badge`, base `Dialog`, `OverlayView`, `widget-shell`, `status-stack.css`, `src/aro/ui.tsx` | Gallery before/after, a11y checks |
| 4 | Polish `Kbd`, `Skeleton`, `Checkbox`; add `FieldMessage` | Gallery, contract entry in this file |
| 5 | `/aro-design` complete across theme matrix | Screenshots attached |
| 6 | Call-site migration, largest offender first, baseline lowered each change | Ratchet only shrinks |
| 7 | Theme reset (`--radius-*: initial`) | No straggler regressions |
| 8 | Update this file; delete the migration notes it supersedes | Doc matches code |

Audit commands:

```
rg -o --no-filename "rounded-(\[[^\]]+\]|[a-z0-9]+)" src | sort | uniq -c | sort -rn
rg -o --no-filename "shadow-(\[[^\]]+\]|[a-z0-9]+)" src | sort | uniq -c | sort -rn
rg -o --no-filename "#[0-9a-fA-F]{3,8}\b" src --glob "*.{ts,tsx}" | sort | uniq -c | sort -rn
rg -o --no-filename "(p|m|gap)[xytrbl]?-\[[^\]]+\]" src | sort | uniq -c | sort -rn
```

More than three radii or three shadows in use confirms the drift.

**Hard boundaries for phase 1 (do not touch):** backend, IPC and transport,
resolvers, nanostore atoms and their persistence, routing and route wiring,
`@assistant-ui/react` runtime wiring, i18n key names (add keys, do not rename),
public prop APIs of existing components (additive changes only), business
logic in feature code. Visual and primitive layers only.

---

## 16. ADR template (founder or product additions)

`docs/adr/NNNN-short-title.md`

```
# ADR NNNN: <title>
Status: proposed | accepted | scheduled | implemented | rejected
Date / Author:
Context: what changed or was requested, and why now.
Decision: what we will do.
Alternatives considered: including the benchmark comparison.
Impact: tokens, primitives, call sites, i18n, a11y, performance.
Roadmap slot: which step or which later phase implements it.
Acceptance: gallery screenshots, tests, contract entries updated.
```

An ADR is implemented in its own change when its slot arrives, never
mid-step. Accepted ADRs are folded into this document in the implementing
change.

---

## 17. Before you add something: checklist

- [ ] Reused a primitive (`Button`, `SearchField`, `SegmentedControl`,
      `ListRow`, `Loader`, `ErrorState`, `LogView`, `ConfirmDialog`, `Kbd`,
      `Skeleton`)?
- [ ] One role from the Shape table; radius, elevation and hairline come from
      it?
- [ ] Zero raw colors, shadows, radii, spacing, type, z values?
- [ ] No `className` overriding a primitive's padding, size, radius or chrome?
- [ ] Nested radii concentric; no same-role boxes nested; adjacent controls
      share a size?
- [ ] All states implemented and shown in the gallery (rest, hover, focus,
      pressed, selected, disabled, loading, error)?
- [ ] Motion uses tokens, named properties, no `transition-all`, reduced
      motion honored?
- [ ] Tips only where hover teaches something; no kebab tips; no native
      `title=`; keybinds via `TipKeybindLabel`?
- [ ] Contrast checked in all six themes, glass on and off?
- [ ] Strings via `useI18n`, all locales updated, RTL and long strings OK?
- [ ] No automatic navigation, focus steal, or pane opening from background
      events?
- [ ] Direct manipulation paints immediately and rolls back on failure?
- [ ] No new store imports inside a design-system primitive?
- [ ] `no-raw-visuals` passes and the baseline did not grow?
- [ ] Touched a primitive, token, variant or role? This file updated in the
      same change.

### Shared layout and interaction contracts

- Codex Desktop is an opt-in palette (`codex`), separate from the Codex layout
  profile. It uses screenshot-derived charcoal surfaces, 13px workspace text,
  14px conversation text, and 16px line icons in workspace chrome. Existing
  palettes remain unchanged. Select it in Appearance > Color Theme.
- The pinned task summary is a non-modal complementary region, not a menu.
  It opens on first viewing a started task without moving focus. Explicit
  Show/Hide controls retain the choice per session during the app run, including
  later turns and switching away and back. Outside clicks do not dismiss it.
  The full workspace panel remains independently toggleable.

- Page headers and form rows respond to their pane container, not only the
  window width. Header actions wrap before colliding with page titles.
- Switch geometry belongs to the primitive; host-theme selectors must not
  override its track or thumb. Both implementations share thumb color and
  elevation tokens and preserve RTL travel.
- Interactive list rows support Enter and Space without intercepting nested
  control events. Disabled rows cannot activate.
- Sheets use fast/base motion tokens and honor reduced motion. Preserve
  Radix focus management and dismissal rather than replacing it.
- Pinned task content is evidence from the owning session: attachments, process
  registry, plan, goals, subagents, branch PR and repository changes. Never seed
  cards with copied reference-chat content. Disclosures retain content for
  motion while making collapsed and hidden controls inert. Pin identity follows
  the conversation lineage through compression.
- In the Codex preset, the pinned summary floats in the gutter beside the reading
  column and does not move it. When the chat pane is narrower than 1352px
  (`SUMMARY_DOCK_BELOW_PX`; the card no longer fits beside the 736px column) it docks to
  the header edge as a full-width sheet (`data-docked`); the header grows by the sheet's measured
  height (`--aro-summary-dock-h`, set instantly) so the transcript starts below it.
  Unverified live. Toggling it must not resize or translate the reading column or its
  scrollbar. Its header toggle owns visibility; no duplicate cross lives in the
  card. The transcript's scrollbar ends above the measured composer footprint.
