# OLYQA folded-ribbon logo — asset contract

> **Superseded (2026-12-19):** the folded-ribbon mark below was replaced by the OLYQA mark. See `docs/brand/BRAND.md` §6. This page is kept as history.

**Status:** Approved visual direction; source-traced candidate, pending final design/size QA and full platform packaging verification. Do not merge to `AroMain` until the acceptance gate passes.

## Canonical mark (no tile)

| Asset | Format | Treatment | Use |
| --- | --- | --- | --- |
| `assets/aro-mark.svg` | SVG | Satin silver / graphite gradient | Canonical geometric ribbon source for platform generator; marketing/large UI |
| `assets/aro-mark-flat-light.svg` | SVG | Flat #F2F3F5 | Sidebar/titlebar/tray glyph on dark surfaces |
| `assets/aro-mark-flat-dark.svg` | SVG | Flat #292B30 | Glyph on light surfaces |
| `assets/aro-mark-flat-black.svg` | SVG | Solid black | Mask/fallback/embossed materials |
| Approved 3D concept artwork | Raster reference | Metallic/silver | Visual comparison ONLY; keep out of icon generator unless licensed artwork and transparent edges have been inspected |

All canonical SVGs use the same `0 0 32 32` viewBox and have **transparent backgrounds**. The A is one compound filled shape, not a bordered rounded square. OLYQA is not required to be emerald.

## Generated formats and platform consumers

Regenerate with `node scripts/generate-icons.mjs` or run `scripts/generate_icons.py` under the locked Python environment with Pillow and resvg-py; validate with `--check`. The generated artifacts are committed.

| Surface | Generated output | Required formats |
| --- | --- | --- |
| Windows native Desktop | `apps/desktop/assets/icon.ico`, `icon.png`, `icon-dark.ico`, `icon-dark.png` | ICO 16–256; PNG 1024 |
| Windows MSIX / Store | `apps/desktop/assets/appx/*` | PNG scaled 100/125/150/200/400; 44px targetsize 16–256 |
| macOS desktop | `apps/desktop/assets/icon.icns`, `apps/desktop/assets/icon.icon/` | ICNS 16–1024; layered Icon Composer light/dark/mono for macOS 26 |
| Installer | `apps/bootstrap-installer/src-tauri/icons/*` | PNG 32/128/256, ICO, ICNS and Icon Composer |
| Website / web | `website/static/img/favicon*.{svg,png,ico}`, `web/public/favicon.ico` | SVG glyph without a tile, PNG 16/32/180, ICO 16/32/48 |
| Desktop/Web/Prototype inline | `apps/desktop/public/aro-icon.svg`, `web/public/aro-icon.svg`, `prototype/public/aro-icon.svg` | Transparent SVG; shared path from canonical mark |
| Native UI, loading, setup | `apps/desktop/src/components/brand-mark.tsx`, `apps/desktop/src/aro/Icons.tsx`, installer `BrandMark` | Render transparent SVG, no in-mark tile |

**Important distinction:** the symbol itself has no container. macOS/Windows native icon packaging may impose a platform background or mask, stored separately from `assets/aro-mark.svg`. Existing generated filenames and older compatibility names are retained until consumer migrations can be proved safe.

## Acceptance gate before merge

- [ ] SVG validates and contains no embedded fonts, scripts, external assets, background rect, or network loads.
- [ ] Canonical shape shows recognizable negative space at 16, 20, 24, 32, 64, 256 and 1024 px.
- [ ] Favicon is visible in dark and light browser tab modes; 16px accessibility contrast acceptable.
- [ ] Generator write and `--check` both succeed; icons freshness workflow has zero diff after regeneration.
- [ ] Windows ICO and MSIX logos pass size/alpha/visibility and Windows packaging smoke tests.
- [ ] macOS legacy ICNS and Icon Composer Clear/Tinted output pass native visual QA.
- [ ] Desktop and installer BrandMark/LogoMark render in live onboarding, loading and settings.
- [ ] Desktop/Web/CLI/website and README identity assets consistent; no in-app hardcoded old emerald A remains.
- [ ] Preexisting user data, credentials, running agents and `AroMain` worktrees remain untouched.
- [ ] Owner approves final traced SVG geometry after side-by-side comparison with approved raster concept.

**Rollback:** revert the dedicated logo PR, restoring all previously committed generated platform assets and original SVG source as a single atomic change. No data migrations are involved.
