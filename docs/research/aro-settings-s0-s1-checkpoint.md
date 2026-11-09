# Aro Settings S0–S1 — Inventory and Dynamic Form Contract

**Status:** Implemented first source-level S0/S1 slice; **not validated or approved**.  
**Pinned baseline:** `AroMain` at `f0ef52ced6e4be21fba1cb7c753cecfe2513f410` (2026-11-09).  
**Issue:** [Aro Settings S0–S6 #26](https://github.com/samjuniors/Aro/issues/26).  
**Canonical master plan:** [Aro Master Roadmap](../../.agent/aro-program/MASTER-ROADMAP.md).  
**Detailed design:** [Settings S0–S6 Notion](https://app.notion.com/p/4134f681d488819dbc60cff8b780d6bc).

## Why this slice

Aro already has a schema-driven config editor, a hand-built Settings manifest/search, and selected-provider Voice visibility. Replacing them with a new framework would duplicate state and introduce migration risk. S1 adds a **read-only Aro-owned descriptor adapter** which consumes the existing contracts, preserves explicit deep links and never stores actual values or secrets in UI metadata.

## Inventory snapshot

`aro-settings-s0-inventory.csv` covers **103 declared curated config keys**, mapped to the exact existing Settings subpages:

| Section | Keys |
| --- | ---: |
| Model | 2 |
| Chat | 4 |
| Workspace | 8 |
| Safety | 7 |
| Browser | 3 |
| Memory | 12 |
| Voice | 45 |
| Advanced | 22 |

Appearance has no generic schema keys; hand-built UI, provider credentials, local preferences, installer and dynamically installed extensions are **not** in this CSV. These rows are not an installed-package count, and many voice rows are already conditionally hidden.

**Inventory fields:** config section, key, subpage, renderer, persistence pathway, intended request scope, backend/CLI/Web consumer trace status, secret-data verification, risk and disposition. `NOT_YET_TRACED` means *do not delete*. Scope and consumers must be verified against the Python backend, gateway, CLI/TUI and Web before any pruning.

## Implementation

- New `apps/desktop/src/app/settings/dynamic-config-settings.ts` builds descriptors from the existing backend schema + current config, through `sectionFieldEntries` and `configSubpageForField`.
- Descriptor fields carry the owner section, subpage, schema, source (`backend` | `existing-config` | `stt-provider-bootstrap`), profile scope and visibility (`visible` | `inactive-capability` | `explicit-deep-link`).
- **No credential/config values enter descriptors**, no new provider choice is inferred from unset STT, and the editor continues to disclose inactive voice-provider fields only when a saved field is explicitly requested.
- `ConfigSettings` now uses the common descriptor pipeline for its rendered rows, without changing its existing scoped autosave, backend RPCs, confirmation dialogs, component geometries or import/export semantics.
- Unit tests cover schema vs stored-field fallback, STT bootstrap, provider gating and deep links, context subpages and no value leakage.

## Known risks and QA gates

- [ ] Run repo TypeScript typecheck, unit tests (`dynamic-config-settings.test.ts`, `config-settings.test.tsx`, voice-provider search tests), lint and Desktop Playwright; attach commit SHA + commands + exit codes.
- [ ] Verify multi-profile config save/reconnect and deep-link behavior on actual Windows Desktop; Web/TUI consistency remains unverified.
- [ ] Complete owner → backend consumer → CLI/Web/runtime consumer mapping for all 103 keys plus hand-built controls.
- [ ] Verify exports/imports do not leak secrets; **not addressed by S1**. Distinguish an intentionally exported configuration file from a sanitized diagnostics bundle.
- [ ] Confirm no Settings row missing from search and no search hit pointing to a hidden/unavailable field.
- [ ] Review effective source/inheritance/security policy with runtime owner before displaying a purported override or implementing reset.
- [ ] Review and migrate legacy data only in separately tested PR; do not delete internal `hermes` compatibility contracts merely to rebrand.
- [ ] Confirm Github Actions eligibility/branch protection. Last check: `AroMain` unprotected, workflows failing initial jobs, and connected Windows machines offline.

**Exit status:** S0 inventory **partial** (curated fields mapped, consumer graph pending); S1 **initial implementation committed**, not accepted. S2–S6 remain separate implementation tracks. No visual palette change, AroMain merge, release, or Windows QA claim.
