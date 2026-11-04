# Research 41: Cross-interface agent profiles audit and sync contract

Date: 2026-11-04. Baseline: AroMain @ 7236de8711; Windows.
Investigation for Notion Roadmap Backlog Rank 6 / P18: audit profile routing,
selection, and isolation across Desktop, Web, CLI, TUI, and headless gateways.

## 1. Architectural Landscape & Existing Interfaces

1. **Storage & Isolation Boundary** [Verified]:
   - Profiles are isolated directories: default is `~/.hermes`, named profiles live in `~/.hermes/profiles/<name>`.
   - Each profile owns its `config.yaml`, `.env`, `state.db` (sessions, memories), `skills/`, and `plugins/`.
   - `hermes_constants.get_hermes_home()` resolves context-local override -> `HERMES_HOME` -> platform default.
   - Coupling profiles via live inheritance is rejected by design (AGENTS.md invariant; profiles are independent).

2. **CLI & Web Profile Selection** [Verified]:
   - CLI uses `hermes -p <name>` (ephemeral per-command) or `hermes profile use <name>` (sticky).
   - Sticky active profile is written to `~/.hermes/active_profile` via `set_active_profile()`.
   - Web router `POST /api/profiles/active` delegates directly to `set_active_profile()`.

3. **Desktop (Electron) Profile Preferences** [Verified]:
   - Desktop uses `createDesktopProfilePreferences` (`active-profile.json`) with `readActive()` and `remember()`.
   - IPC `hermes:profile:set` writes Desktop's internal JSON, tears down the primary backend, and reloads the window.
   - Electron backend pool (`backend-pool.ts`) spawns on-demand secondary backends for multi-profile chats.
   - Desktop renderer uses `SessionOwnerRoute` (`$activeGatewayProfile`, `$newChatProfile`, `$newChatConnectionId`) to route sessions to specific local or remote backends.

4. **TUI & Gateway Scoping** [Verified]:
   - TUI gateway (`tui_gateway/server.py`) wraps RPC methods with `@_profile_scoped`.
   - Gateway turn loop (`gateway/run.py`) wraps execution in `_profile_runtime_scope`.
   - Multiplexing safety: process serves profiles without leaking secrets or cross-contaminating cache prefixes.

## 2. Identified Gap: CLI-Desktop Active Profile Asynchrony

- **Symptom**: When a user switches profiles in Desktop UI (`hermes:profile:set`), it updates `active-profile.json` but does not update `~/.hermes/active_profile`. The terminal CLI (`hermes <cmd>`) continues to read the old active profile. Conversely, running `hermes profile use <name>` in the terminal changes `~/.hermes/active_profile`, but an open Desktop window does not hot-reload its active profile until restarted.
- **Root Cause**: Two distinct files track active profile: `~/.hermes/active_profile` (plain text, CLI/Web) and `active-profile.json` (JSON, Desktop).

## 3. Decision & Recommended Strategy

1. **Dual-write on explicit Desktop switch** [Decision]:
   - In `apps/desktop/electron/main.ts` `hermes:profile:set`: write `next` to `desktopProfilePreferences.remember()` AND update `~/.hermes/active_profile` via `fs.writeFileSync`.
   - Keeps CLI and Desktop aligned when the user explicitly switches the primary profile in Desktop.
2. **Preserve Window-Scoped Routes & Remote Overrides**:
   - Multi-window Desktop instances or multi-profile chat tabs (`defaultRoute`, `WindowConnectionRoute`) keep their explicit connection/profile route without being clobbered by ambient CLI changes.
3. **Preserve Independent Isolation & Zero Shared State**:
   - Zero config inheritance between profiles; no shared caches; prompt byte-stability preserved.

## Sources
1. Notion Architecture Gap Analysis & Extraction Decisions (2026-10-28; `NOTION-SOURCES.json` page 6).
2. Aro Codebase: `hermes_constants.py`, `hermes_cli/profiles.py`, `apps/desktop/electron/desktop-profile.ts`, `apps/desktop/electron/main.ts`.
