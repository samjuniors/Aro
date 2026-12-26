# OLYQA Brand Guidelines

> Source of truth for the OLYQA identity in this repository: product strings,
> desktop app, CLI banner, website, docs and icons. Derived from the OLYQA Brand
> Identity Kit v1.0 (Dec 2026). OLYQA was previously released as **Aro**; the

## 1. Brand architecture

```
samjuniors (company)
└── OLYQA (product)  — autonomous AI software-engineering agent
    ├── OLYQA Agent    — the agent core
    ├── OLYQA CLI      — terminal surfaces (REPL, TUI)
    ├── OLYQA Desktop  — the native desktop app
    └── OLYQA Cloud    — the optional hosted gateway
```

- Products are never prefixed with the company name in UI ("OLYQA Desktop",
  not "samjuniors Desktop").
- `samjuniors` appears as the byline/maker in notices and footers.
- Handle: `@olyqa`.

## 2. Wordmark rules

- **Wordmark:** `OLYQA`, all capitals, in prose and UI.
- Pascal case only inside code identifiers (`Olyqa…`); the pre-rebrand `Aro…`
  identifiers stay where they name install identity (§8).
- First mention in long-form copy: "OLYQA, by samjuniors".

## 3. Voice (from SOUL.md)

Direct and terse. Match reply length to the weight of the ask. No filler, no
restating the question, no narrating tool calls the user can already see.
Plain claims over adjectives. When unsure, say so plainly.

## 4. Color

Neutral carbon charcoal (no blue undertone) with controlled green execution
cues. **90/10 rule:** charcoals, silver and white carry 90% of every layout;
green is reserved for active signals, focus and primary actions.

| Token | Value | Usage |
| --- | --- | --- |
| Deep Charcoal | `#121214` | Light-mode logo ink, headings, deepest dark layer |
| Charcoal | `#18181B` | Primary dark canvas; app-icon tile |
| Elevated Charcoal | `#27272A` | Cards, terminal containers, code blocks, dividers |
| Electric Mint | `#4ADE80` | Dark-mode accent: mark triangle, primary CTAs, live status |
| Signal Green | `#16A34A` | Light-mode accent: mark triangle, highlights |
| Silver | `#E2E8F0` | Secondary ink on dark |
| Crisp White | `#FFFFFF` | Dark-mode logo ink, light canvas |

- Accessibility: Signal Green is 3.3:1 on white, so it carries Deep Charcoal
  text (5.7:1) on buttons, and small green text on white uses `#15803D` (5.0:1).
  Electric Mint on Charcoal is 10.2:1.
- Status colors stay semantic: red for failure, amber for warning, green for
  success; pair color with text or an icon.
- The default desktop theme ("OLYQA Signature", id `codex`) carries this
  palette (`apps/desktop/src/themes/presets.ts`, `src/aro/codex-theme.css`).
  Other built-in themes keep their own palettes.

## 5. Typography

| Role | Face | Notes |
| --- | --- | --- |
| Heading / display | Space Grotesk 700 | Tighten letter-spacing slightly (-0.02em) |
| Body & product UI | Inter 400/500 (brand kit) | The desktop app still ships Geist Sans as its UI face (decision D2, 2026-11-28) until a switch is decided |
| Code, CLI, status tags | JetBrains Mono 500 | In the desktop app: code, diffs, logs and commands only (`apps/desktop/DESIGN.md` 3.6) |

All three brand faces are free Google Fonts.

## 6. Logo

- **Mark:** three interlocking hexagon bands with a uniform inner channel and a
  flush, centred play triangle. **Wordmark:** OLYQA with the sliced Q tail and
  the crossbar-less A chevron.
- **Lockups** (`assets/brand/`):
  - `olyqa-horizontal-dark-accent.svg` — Crisp White + Electric Mint, for dark surfaces (primary)
  - `olyqa-horizontal-light-accent.svg` — Deep Charcoal + Signal Green, for light surfaces
  - `olyqa-horizontal-{dark,light}-mono.svg` — single colour; the triangle is negative space
  - `olyqa-icon-*.svg` — the same four treatments for the mark alone
- **Icon-only below 100 px** of width; use the horizontal lockup above that.
- **Loading screen:** the desktop app shows the mono mark in soft grey with one light
  sweep, on a faint pastel tint (`apps/desktop/index.html`). The only place the mark moves.
- **Clear space:** at least the height of the letter O on all four sides.
- **Never** stretch, rotate, add drop shadows or recolor the emblem.
- **Canonical sources for generation:** `assets/olyqa-mark.svg` (two-colour mark
  on a 100-unit square with authored clear space) and `assets/olyqa-mark-mono.svg`
  (bands only). `scripts/generate_icons.py` composes every platform icon from
  them on the Charcoal tile; commit its outputs (the freshness check fails on
  drift). Web and app outputs are named `olyqa-icon.svg` and
  `olyqa-mark-flat-*.svg`; `nous-girl*.png` keeps its upstream name because
  consumers still reference it.
- **Provenance:** the kit's SVGs are traced from a raster (1 px stair-step
  edges). The files in this repo straighten those edges with a corner-keeping
  simplification (no corner moves by more than 1.6 kit units). Replace them with
  a designer-drawn vector master before any trademark filing or print use.

## 7. Attribution (MIT — required)

Every distribution surface carries: OLYQA is a fork of Hermes Agent by Nous
Research, MIT. See `NOTICE`. Upstream "Hermes" marks belong to their owners.
Keep upstream notices intact in all derivative distributions.

## 8. Identifiers

The rename changed what people see, not what installs are keyed on. These keep
their pre-rebrand spelling so beta installs update in place and keep their data:

| Kind | Value | Why it stays |
| --- | --- | --- |
| App IDs | `com.samjuniors.aro*` | OS identity, Windows upgrade GUID, update channel |
| Desktop userData | `Aro`, `AroBeta`, … | Window state, local settings and credentials of existing installs |
| Release artifacts | `Aro-<version>-…` | The update feed and install scripts expect these names |
| CLI | `olyqa` (plus internal `hermes*` aliases) | Scripts and docs on users' machines |
| Env vars | `ARO_*` (with legacy `HERMES_*` fallbacks) | Existing configs |
| MSIX org | `Samjuniors.Aro*` | Package family of existing installs |
| Repo | `samjuniors/OLYQA` | Release and update URLs |

The home dir moved to `~/.olyqa` (`%LOCALAPPDATA%\olyqa` on Windows) in 1.0.0; the installers copy
the user data of a pre-1.0.0 `~/.aro` over once (`aro_migration.py`) and leave the old folder alone.

Display names that did change: `OLYQA`, `OLYQA Light`, `OLYQA Agent` (desktop
variants), Windows `OLYQA.exe`, macOS `OLYQA.app`.

## 9. Do / Don't

| ✅ Do | ❌ Don't |
|---|---|
| "OLYQA" in prose and UI | "Aro" in new user-facing copy, or "Olyqa" in prose |
| Charcoal surfaces, green for actions and status | Green backgrounds or large green areas |
| The white-and-mint mark on dark, charcoal-and-green on light | Recolor, outline or add effects to the mark |
| Keep `NOTICE` + LICENSE in every package | Ship a build without upstream attribution |
| Change install identifiers only with a migration | Rename an identifier in §8 as a "string fix" |
