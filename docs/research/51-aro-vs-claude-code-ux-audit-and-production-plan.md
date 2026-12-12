# Aro Desktop vs Claude Code: UI/UX + backend audit and production plan

Date: 2026-11-28. Branch: `feat/aro-ui-audit-vs-claude-code` (cut from
`feat/aro-cloud-gateway-agent-routing`; that branch's uncommitted work was carried
over untouched and is not part of this audit).

Benchmark: the **Claude Code desktop app (Code tab)**, the agent-coding surface
this audit was written from. Companion to doc 50 (`50-desktop-frontend-audit-and-improvement-plan.md`),
which covers layout bugs, motion, a11y, i18n and onboarding; this doc does not
repeat those and focuses on **visual identity, typography, spacing, density, agent-UX
patterns and the backend contracts behind them**.

## 0. Method and limits

- **Aro: measured statically** from `apps/desktop/src` (grep counts below are
  reproducible; commands in §6). Contracts read: `DESIGN.md`, `LAYOUT-UX.md`,
  `LIVE-PARITY-AUDIT.md`, `src/aro/tokens.css`, `agent/plan_prompt.py`.
- **Claude Code: observed qualitatively** from the running product. No pixel
  values were measured from it; where this doc says "Claude Code does X" it is a
  pattern, not a number to copy. Do not port its brand (palette, fonts, logo).
- **Not done**: no side-by-side live screenshots this pass. Every visual finding
  below must be confirmed in the running app before its fix is called done
  (AGENTS.md §11).

## 1. Executive summary

Aro has **more capability than Claude Code** in almost every backend area
(gateway platforms, cron, kanban, memory, fleet, profiles, voice). It loses on
**coherence**: three visual languages coexist, the type and radius scales exist
on paper but not in CSS, and the chrome exposes everything at once. Claude Code
feels calmer because it shows **less at a time**, uses **one type family at a
few sizes**, and turns agent work into **a small set of repeatable transcript
patterns** (collapsed tool rows, inline approvals, pinned task list, next-step box).

Top 5 moves, in order of payoff:

1. **Pick one identity** and retire the others (decision D1, §5).
2. **Collapse the CSS type/radius drift** onto the tokens that already exist.
3. **Transcript grammar**: one-line collapsible tool rows, inline approval cards,
   pinned plan under the latest turn, an end-of-turn next-step box.
4. **Progressive disclosure in chrome**: right rail 12 sections → 5 primary +
   overflow; composer footer to 3 always-visible controls.
5. **Make plan mode real in the backend** (tool-layer read-only gate + approval).

## 2. Scorecard

| Dimension | Claude Code | Aro today | Gap |
| --- | --- | --- | --- |
| Visual identity | One language everywhere | Aro Workbench (Space Grotesk, iris) + Codex parity skin (system font, `#181818`) + legacy Hermes/`nous` | **High** |
| Typefaces | 1 UI sans + 1 mono | 9 bundled faces (`tokens.css` §0), 12+ `font-family` declarations | **High** |
| Type scale | Few sizes, consistent leading | 6 tokens defined; **25 distinct `font-size` values** in CSS incl. half-pixels | **High** |
| Radius | Consistent per role | 3 role tokens (7/10/14); **15 distinct px radii**, most common is 8px (not a token) | Medium |
| Spacing | Even rhythm, generous transcript | Tailwind mostly clean; 37 arbitrary spacing classes, 7 `rounded-[…]` | Low |
| CSS architecture | n/a (not visible) | ~10.9k lines across `styles.css` + `src/aro/*.css`; **308 `!important`** | **High** (velocity risk) |
| Chrome density | Few panes, one open at a time | 12 right-rail sections; composer = 2,202-line file with many pills | **High** |
| Transcript patterns | Collapsed tool rows, inline approvals, task list pinned, next-step box | Rich but less uniform; plan lives in rail, not in the turn | Medium |
| Plan mode | Enforced read-only, explicit approval to exit | `/plan` is **prompt-only** (`agent/plan_prompt.py`); no tool gate, 0 desktop refs | **High** |
| Permission modes | Picker + inline approval cards | `approval-mode-pill.tsx` + gateway approvals | Low (verify card UX) |
| Hooks | User-configurable tool hooks | `pre/post_tool_call` exist in Python; ~no desktop surface | Medium |
| Checkpoints/rewind | Yes | Yes (both layers) | None |
| Worktree per session | Yes | Yes | None |
| Subagents/side sessions | Yes, shown as linked rows | `delegate_task`, fleet section | Low (presentation) |
| Breadth (cron, gateway, kanban, voice, memory) | Narrower | **Ahead** | Aro advantage, keep |

## 3. Findings

### 3.1 Identity and typography

- **F1. Three visual languages.** `src/aro/codex-*.css` (5 files, ~1.2k lines)
  implement a ChatGPT/Codex parity skin (`LIVE-PARITY-AUDIT.md`: system font,
  13px, `#181818`). `tokens.css` + `DESIGN.md` describe Aro Workbench (Space
  Grotesk display, Inter body, iris accent). `host-theme.css` (3,655 lines) and
  `styles.css` (3,937 lines) bridge legacy Hermes tokens. Users see whichever
  skin wins the cascade. Claude Code's calm comes mostly from having one.
- **F2. Font sprawl.** Bundled: Space Grotesk, Inter, Newsreader, DM Sans,
  JetBrains Mono, Geist, Cascadia, Monaspace (+ alias). Several are
  user-selectable code fonts, which is fine; the problem is **UI** text drawing
  from more than one sans. Target: 1 UI sans, 1 mono, optional 1 display face
  for brand moments only.
- **F3. Type scale lives in docs, not CSS.** Tailwind side is clean (0
  `text-[Npx]`). CSS side: 13px ×27, 12px ×24, 11px ×10, **10.5px ×9**, 14px ×7,
  10px ×7, **13.5px ×6**, **12.5px ×5**, plus 9/8/17/23/29px and five `rem`
  spellings. Half-pixel sizes render inconsistently across DPI and break the
  "precise" principle. Target: every size maps to `--aro-text-{xs,sm,md,lg,xl,mono}`.
- **F4. Sub-11px text** (10.5, 10, 9, 8px) appears in ~18 declarations. Claude
  Code keeps metadata legible; Aro's tertiary-at-10px likely fails the 4.5:1
  rule in some themes (doc 50 §D). Floor at 11px.

### 3.2 Shape, spacing, cascade

- **F5. Radius drift.** Tokens say 7/10/14; CSS uses 8 (×15), 16 (×7), 12 (×6),
  6, 4, 9, 10, 3, 20, 18, 7, 5. Pill radius written four ways (`9999px`,
  `999px`, `99px`, `rounded-full`). Map 6-8→control, 9-12→panel,
  14-20→overlay, all pills→one token.
- **F6. `!important` ×308.** Symptom of skins overriding the host theme by force.
  Every new screen pays this tax. Fix by putting skins in `@layer` order
  (`base < host < aro < skin`) and deleting `!important` as each rule moves.
- **F7. Arbitrary values** (37 spacing, 7 radius in TSX) are small; ratchet
  them to 0 in `no-raw-visuals` (it already counts hex; extend it).

### 3.3 Density and information architecture

- **F8. Right rail has 12 sections** (overview, changes, terminal, files,
  search, browser, plan, context, sources, git, fleet, launchpad). Claude Code
  exposes ~5 panes (diff, terminal, browser, tasks/plan, files) and opens one
  on demand. Proposal: primary = Changes, Terminal, Files, Browser, Context;
  everything else in an overflow menu or merged (git→Changes, search→Files,
  sources→Context, overview+launchpad→empty state of the rail). No capability
  removed (AGENTS.md §3C).
- **F9. Composer weight.** `app/chat/composer/index.tsx` is 2,202 lines (over the
  2,000-line god-file limit in root `AGENTS.md`) with model, approval-mode,
  context, env, micro-action and directive pills. Claude Code's footer shows
  model, permission mode, attach, send; the rest is a menu. Split the file
  first (own commit), then reduce always-visible pills to 3.

### 3.4 Transcript and agent-UX patterns

Patterns worth adopting (behaviour, not look):

- **P1. One-line tool rows.** Each tool call renders as `verb + target` ("Read
  composer.tsx", "Ran 3 commands"), consecutive calls grouped, details on
  expand, failures auto-expanded. Source: existing tool events from
  `tui_gateway`; presentation only.
- **P2. Inline approval card.** Approval requests appear in the turn with
  Allow once / Always / Deny and the exact command or path. Source: existing
  gateway approval events + `approval-mode-pill`.
- **P3. Pinned plan under the latest turn.** Hermes todos already exist (106 TS
  refs); render the live list under the streaming turn, not only in the rail.
- **P4. End-of-turn next-step box.** Short recap + at most one question with
  1-2 buttons. Needs a real signal: derive from the final assistant message +
  pending approvals; do not invent suggestions client-side.
- **P5. Chapters / turn TOC** for long sessions (scroll-to-turn), from real turn
  boundaries.

### 3.5 Backend contracts

- **B1. Plan mode is advisory.** `agent/plan_prompt.py` tells the model not to
  edit; nothing stops a mutating tool call. Claude Code enforces it. Required
  (AGENTS.md §16, real missing capability): a session-scoped `plan` approval
  mode that rejects mutating tools at the tool-dispatch layer (`model_tools.py`
  `handle_function_call` path), plus an "approve plan → switch mode" action
  exposed over the existing approvals RPC. Must stay prompt-cache safe: mode
  is enforced in dispatch, not by rewriting the system prompt mid-session.
- **B2. Hooks have no surface.** `pre_tool_call`/`post_tool_call` exist in 9
  Python files, ~0 desktop. Add a read-only Settings → Hooks list first
  (what is registered, from where); editing later via `config.yaml`.
- **B3. Turn-state signal for P1/P4.** Confirm `tui_gateway` emits enough to
  group tool calls and mark "turn finished, awaiting user" without the renderer
  guessing. If not, add a typed `turn.summary` event in `tui_gateway/contracts/events.py`.
- **B4. Keep the lead.** Cron, gateway platforms, kanban, memory, profiles and
  voice have no Claude Code equivalent; they belong in the overflow/secondary
  IA, not removed.

## 4. Production plan

Each phase: map table first (AGENTS.md §12) → implement → typecheck/tests →
live side-by-side screenshot → stop. Scope one surface per PR (§13).

| Phase | Work | Exit criteria | Est. |
| --- | --- | --- | --- |
| **0. Decide + baseline** | Resolve D1-D3. Capture baseline screenshots (fresh, streaming, approval, long session) dark+light at 1220×800 and 1920×1032. | Decisions in `DECISIONS.md`; baseline PNGs in `docs/research/screenshots/51/` | 1 d |
| **1. Type + font consolidation** | Map all 25 CSS sizes to `--aro-text-*`; floor 11px; UI uses one sans; extend `no-raw-visuals` to count CSS `font-size` px literals. | 0 off-scale sizes; ratchet green; contrast check all themes | 2-3 d |
| **2. Shape + cascade** | Radius map (F5), one pill token; introduce `@layer` order, delete `!important` per moved rule; retire losing skin per D1. | Radii ⊂ tokens; `!important` ≤ 50; CSS lines −30% | 4-5 d |
| **3. Composer** | Split `composer/index.tsx` into siblings (own commit, no behaviour change); footer = model, approval mode, send + overflow. | File < 800 lines; all existing composer tests pass; every former pill reachable | 3 d |
| **4. Transcript grammar** | P1 tool rows, P2 approval card, P3 pinned plan. B3 if needed. | Real gateway events only; vitest per pattern; E2E: approve + deny + failing tool | 5 d |
| **5. Right rail IA** | 5 primary + overflow (F8); merges listed there. | No section lost (test enumerates every former section reachable); one pane open at a time | 2-3 d |
| **6. Plan mode (backend)** | B1: dispatch-layer gate + approval RPC + desktop mode pill state; tests per `scripts/run_tests.sh`. | Mutating tool in plan mode is refused (invariant test, red on base); approval flips mode; cache prefix unchanged | 3-4 d |
| **7. Next-step box + TOC** | P4, P5, B2 hooks list. | Driven by real events; hidden when nothing pending | 3 d |
| **8. Polish gate** | Side-by-side vs baseline; motion/a11y items from doc 50. | Journey scorecard (`LAYOUT-UX.md` §8) improved on every row | 2 d |

Total ≈ 25-30 engineering days, phases 1-3 parallelisable with 6.

Metrics tracked at every gate: distinct CSS font sizes (25 → 6), distinct radii
(15 → 4), `!important` (308 → ≤ 50), total renderer CSS lines (10.9k → ≤ 7.5k),
always-visible composer controls (→ 3), primary rail sections (12 → 5).

## 5. Decisions needed (owner: product)

- **D1. Identity. DECIDED 2026-11-28: (a) Aro Workbench** (recorded in `.agent/aro-program/DECISIONS.md`). Options were: (a) Aro Workbench (Space Grotesk/Inter, iris) as the only
  skin, Codex parity skin retired; or (b) Codex-parity look becomes the Aro
  default and Workbench tokens are rewritten to match it. Recommendation: **(a)**:
  it is the documented brand, and a parity skin of a competitor is not a moat.
- **D2. UI sans.** Inter (already the body face) vs system font. Recommendation:
  Inter, bundled, for cross-platform consistency.
- **D3. Rail merges** in F8 (git→Changes etc.) are acceptable to product.

## 6. Reproduce the numbers

Run from `apps/desktop/src` (Git Bash):

```bash
grep -rEoh 'font-size:\s*[0-9.]+(px|rem)' --include=*.css . | sed 's/ //g' | sort | uniq -c | sort -rn
grep -rEoh 'border-radius:\s*[0-9.]+px' --include=*.css . | sed 's/ //g' | sort | uniq -c | sort -rn
grep -rc '!important' --include=*.css . | awk -F: '{s+=$2} END{print s}'
grep -rEo '\b(p|px|py|pt|pb|pl|pr|m|mx|my|gap|gap-x|gap-y|space-[xy])-\[[^]]+\]' --include=*.tsx . | wc -l
```

## 7. Phase 1 progress (2026-11-28): type sizes done, font family pending D2

- **Done:** 123 CSS `font-size` literals across 12 files now use `var(--aro-text-*)`.
  Mapping rule: nearest token, ties round up for legibility (8/9/10/10.5px → `2xs`,
  11/11.5/12px and 0.6875-0.75rem → `xs`, 12.5/13px → `sm`, 13.5-14.5px → `md`,
  16 → `lg`, 17/18 → `xl`, 23/24 → `2xl`, 28/29 → `3xl`). One exception kept with
  `design-allow`: the 32px onboarding brand display in `setup-frame.css`.
- **Correction to §3.1 F3/F4:** the real ladder is in `tokens.css` and differed
  from `DESIGN.md` §3.6 (code: xs 12, sm 13, md 14, lg 16, plus `2xs` 10). DESIGN.md
  now mirrors the code. The "floor at 11px" target is replaced by "below 12px only via
  `--aro-text-2xs`" (uppercase mono labels); its contrast is still to check in Phase 8.
- **Enforcement:** new zero-tolerance test in `no-raw-visuals.test.ts` covers all CSS
  including `host-theme.css` and `styles.css` (which the ratchet excludes). It fails on
  base (the same pattern matched 124 lines before the change, by grep; the test itself
  was not run against base) and passes now. `vitest run no-raw-visuals src/themes src/aro
  src/components/onboarding`: 454 tests pass.
- **Live check** (design mode, `aro-renderer`, `?seed=1&approval=1`): tokens resolve
  at the root (`data-theme="codex"`); the seeded workspace renders only ladder sizes
  (11px ×1 from a Tailwind/TSX source, 12/13/14/18px). Mapped selectors (session rows,
  approval card header) compute 13px (were 12.5px).
- **Open:** (1) **D2**: the live UI sans is **Geist Sans** (65 text nodes), not Inter;
  mono is JetBrains Mono; Space Grotesk appears once. D2 should choose Geist vs Inter.
  (2) The default root theme is still `codex`. Retiring it is Phase 2 (D1).
  (3) TSX inline `fontSize` values are not yet counted by the ratchet.

## 8. D2 applied (2026-11-28): Geist is the single UI sans; Phase 1 complete

- Aro themes `nord` (was Inter), `paper` and `ink` (were DM Sans) now use the same
  `"Geist Sans", "Geist", system` stack as `obsidian` and `daylight` (`themes/presets.ts`).
  Legacy upstream palette themes and the user chat-font picker are unchanged on purpose.
- `DESIGN.md` §1 and `docs/brand/BRAND.md` updated; decision in `DECISIONS.md`.
- Tests: `vitest run src/themes` 160 pass.
- Live (design mode, theme `paper`): `--dt-font-sans` resolves to Geist, the font is
  loaded, and rendered text is Geist Sans ×72, JetBrains Mono ×30, Space Grotesk ×1
  (display heading). Before this change `paper` would have rendered DM Sans.
- **Next:** Phase 2 (radius map, `@layer` cascade, retire the Codex skin per D1).

## 9. Phase 2 progress (2026-11-28): radii done; premise of F1 corrected

- **Radius map done:** 116 CSS radius declarations across 15 files now use role tokens.
  Two tokens added to `tokens.css`: `--aro-radius-detail` (4px, inline marks) and
  `--aro-radius-pill` (9999px). Rule: nearest of 4/7/10/14, ties round down, ≥50px → pill;
  `0`, `%`, `inherit` stay. The undefined `--aro-radius-sm` (2 uses) now points at `detail`.
  Two `calc()` radii kept with `design-allow` (composer concentric ring, legacy scalar pill).
  New zero-tolerance test in `no-raw-visuals.test.ts`; CSS `em` font sizes stay legal
  (relative sizing). DESIGN.md §3.1 updated.
- **Verification:** `vitest run src/aro src/themes src/components` 1,952 pass. Live
  (design mode, seeded approval): every rendered radius is 4/7/10/14px or 50%.
- **Correction to F1 and D1 premise.** "Codex" in this codebase is **not** a parity
  skin beside an Aro skin. `main.tsx` always sets `data-aro-shell='codex'`,
  `design-axes.ts` always sets `data-design='codex'`, and the default theme id is
  `codex` ("Aro's three-colour signature: graphite ink / satin silver / soft lime").
  The five `codex-*.css` files (~1.2k lines, ~330 `[data-aro-shell='codex']` selectors)
  are the **only** shell layout. Deleting them would delete the app's layout, so the
  "delete" step of Phase 2 is wrong as written. What D1 actually needs:
  1. **Rename** the shell from Codex to Aro (attribute, `data-design`, file names,
     `.aro-codex-*` classes). Mechanical, no visual change.
  2. **Theme id `codex` → `aro`** with a one-time `localStorage['aro.theme']` migration,
     so existing users keep their theme.
  3. **Palette question:** the default (`codex`) palette is graphite/silver/lime, while
     DESIGN.md/BRAND.md describe Workbench as iris-accented (`obsidian`). Pick which
     palette is the Aro default.
- **Not started:** `@layer` cascade and `!important` reduction (308).

## 10. Phase 2 continued (2026-11-28): palette kept, rename deferred, first `!important` pass

- **Palette (owner):** default stays **Aro Signature** (internal id `codex`: graphite,
  satin silver, restrained lime). DESIGN.md §1 updated; BRAND.md already graphite-first.
- **Rename deferred, not done:** no user-visible text says "Codex" (picker label is
  "Aro Signature"; remaining "Codex" strings are the real Codex import/runtime features).
  Renaming the internal ids needs a migration of persisted theme prefs for zero visible
  gain, so it is logged in `docs/research/04-rebrand-log.md` with the deep rebrand.
- **`!important`: 314 → 287 occurrences** (the earlier "308" counted lines). Method, so it
  can be repeated for other screens:
  1. In the running renderer (design mode, seeded approval session), walk the CSSOM for
     Aro's own unlayered `!important` declarations, skipping `:hover`/`:focus`/scrollbar
     selectors, inactive `@media` and anything that matched no element.
  2. For each one, drop its priority in the CSSOM and diff the full computed style of the
     matched elements in 4 states (Aro Signature light + dark, Obsidian dark, Paper light).
     87 longhands in 16 rules showed no change.
  3. Remove those flags in source, then A/B the **whole page** (every element plus
     `::before`/`::after`, transitions frozen) with the set toggled together. That caught
     interactions single toggles missed: the `.new-session-action` background and border,
     the composer Send button `color` (base and `:disabled`), and the thread user-bubble
     `border`. Those 5 flags were restored. The final 27 removals: **0 diffs in all 4 states**.
  - The existing `css-important` ratchet baseline is lowered (host-theme 143 → 123, the
    codex-* files −7). `vitest run css-important no-raw-visuals src/aro src/themes` pass.
- **Coverage limit:** only rules that match the seeded workspace were tested. The other
  ~280 flags style settings, onboarding, menus, the right rail and hover/focus states;
  each needs the same probe with that screen open. `@layer` restructuring was **not**
  attempted: our unlayered CSS already beats Tailwind's layered utilities, so most
  remaining flags fight our own rules, and the probe is the safer tool.
