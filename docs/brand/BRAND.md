# Aro Brand Guidelines

> Source of truth for the Aro identity. surfaces: product strings, desktop app,
> CLI banner, website, docs, and the prototype in `prototype/`.
> Rebuilt from the brand pass record (the original file was lost with a sandbox
> reset; semantics preserved, wording tightened).

## 1. Brand architecture

```
samjuniors (company)
└── Aro (product family)
    ├── Aro Agent    — the agent core
    ├── Aro CLI      — terminal surfaces (REPL, TUI)
    ├── Aro Desktop  — the native desktop app
    └── Aro Harness  — orchestration (subagents, runs, gateway, cron)
```

- The family is "the **Aro family**". Products are never prefixed with the
  company name in UI ("Aro Desktop", not "samjuniors Desktop").
- `samjuniors` appears as the byline/maker, lowercase, in notices and footers.

## 2. Wordmark rules

- **Wordmark:** `Aro` — capital A, lowercase r-o. Never `ARO`, `ARO AGENT`,
  or `AroAgent` in prose.
  - Exception: code constants and Pascal-case identifiers (`AroAgent`,
    `ARO_DESKTOP_VARIANT`, `Samjuniors.AroAgent`).
- Full product names: "Aro Agent", "Aro CLI", "Aro Desktop", "Aro Harness".
- First mention in long-form copy: "Aro Agent, built by samjuniors".

## 3. Voice (from SOUL.md)

Direct and terse. Match reply length to the weight of the ask. No filler, no
restating the question, no narrating tool calls the user can already see.
Plain claims over adjectives. When unsure, say so plainly.

## 4. Color

Aro's product direction is **grayscale-first**: Codex-inspired layout structure, Linear-like hierarchy, and Apple-like restrained finish. The Aro mark uses neutral graphite, silver, and white; it is not tied to any accent color.

| Token | Value | Usage |
| --- | --- | --- |
| Graphite 950 | `#111214` | Dark background |
| Graphite 900 | `#1B1C1F` | Panels and surfaces |
| Graphite 700 | `#303136` | Borders and separators |
| Silver 100 | `#F2F3F5` | Flat light mark for dark UI |
| Graphite 800 | `#292B30` | Flat dark mark for light UI |
| Satin silver | `#F7F8FA` to `#8F949F` | Large logo artwork only |
| Daylight | `#F7F7F8` | Light UI surface |
| Optional emerald | `#348D77` | Occasional accent, never required for logo recognition |

- Status colors remain semantic: red for failure, amber for warning, green for success; combine color with accessible text/icons.
- Preserve existing stored themes while migrating UI tokens; logo adoption alone does not authorize a wholesale visual redesign.
- The previous emerald gradient remains a historical brand style, not the default mark.

## 5. Typography

- UI + wordmark: **Geist Sans** (single UI sans, decision D2 2026-11-28); Space Grotesk for display headings only; JetBrains Mono for code.
- Code, terminal, identifiers: **JetBrains Mono**.
- Monospace is a first-class voice — paths, commands, statuses are mono by default.

## 6. Logo

- **Approved direction:** one standalone, folded-ribbon **A** symbol, with no square, outline, ring, badge, text, or decorative container in the actual mark.
- **Canonical SVG:** `assets/aro-mark.svg` is the editable satin-silver vector mark and the source for platform icon generation. Its exported variants `assets/aro-mark-flat-light.svg` and `assets/aro-mark-flat-dark.svg` are solid-color transparent SVGs; `assets/aro-mark-flat-black.svg` is a mask/fallback.
- **Practical sizes:** use flat single-color versions at 16-32 px (favicon, titlebar, tray, menus). Satin is appropriate for larger app artwork and splash/marketing graphics. Do not use the concept raster as a vector source.
- **OS icons:** a system-required Windows/macOS icon tile may be generated around the mark. This plate is not part of the trademark/logo, and inline marks must never introduce the plate.
- **Pipeline:** `scripts/generate_icons.py` composes icons from the mark and platform-specific backgrounds for ICO, ICNS, Icon Composer, MSIX, Web and installer assets. Commit generated assets and run its freshness tests.
- **Safety:** retain old shipped paths/aliases until consumers are migrated. Verify the smallest 16/20/24/32 px sizes and dark/light contrast in actual application builds.
- **Provenance:** the selected concept was raster; this vector is a traced production candidate and should receive final designer review before any public trademark/brand release.

## 7. Attribution (MIT — required)

Every distribution surface carries: Aro Agent is a fork of Hermes Agent by
Nous Research, MIT. See `NOTICE`. Upstream "Hermes" marks belong to their
owners. Keep upstream notices intact in all derivative distributions.

## 8. Identifiers

| Kind | Convention | Examples |
|---|---|---|
| App IDs | `com.samjuniors.aro*` | `com.samjuniors.aro`, `com.samjuniors.aro-light` |
| CLI | `aro` (primary), `hermes*` (compat aliases) | `aro`, `aro-agent`, `aro-acp` |
| MSIX org | `Samjuniors.*` | `Samjuniors.AroAgent` |
| Deep links | `aro://` (post deep-rebrand) | replaces `hermes://` |
| Home dir | `~/.aro` (post deep-rebrand) | replaces `~/.hermes` |
| Env vars | `ARO_*` (with legacy `HERMES_*` fallbacks) | `ARO_DESKTOP_VARIANT` |

## 9. Do / Don't

| ✅ Do | ❌ Don't |
|---|---|
| "Aro" in prose, "Aro Agent" for the core | "ARO", "AroAgent" in prose |
| Graphite/silver as the mark, semantic status colors | Hardcoded emerald gradient on the new logo |
| Keep `NOTICE` + LICENSE in every package | Ship a build without upstream attribution |
| `aro` as the documented entry point | Removing `hermes` aliases (compat window) |
| `docs/brand/BRAND.md` as identity source | Hardcoding brand strings outside product-identity files |
