# OLYQA Desktop — Full Agent Gap Audit

> **Status:** Source audit on branch `OLYQA` @ `713db017` (2026-12-26).
> **Scope:** Complete `apps/desktop/` application plus its `tui_gateway/` and `tools/` bridges, covering **Settings**, **Plugins / Capabilities / Skills / MCP / Toolsets / Connectors**, **Browser / Preview / Artifacts / Right Side Panels**, and **Core Agent Experience & Developer Ergonomics**.
> **Benchmarks:** Antigravity, Claude Code (desktop/CLI workflows), OpenAI Codex Desktop, and OpenCode.
> **Companion doc:** See [`LIVE-PARITY-AUDIT.md`](./LIVE-PARITY-AUDIT.md) for visual/layout parity checks against Codex Desktop. This document audits **real coding-agent capabilities, correctness, safety, and workflow depth** from verified source code.

---

## Executive Summary

OLYQA Desktop already has unusually strong foundations for a local-first desktop agent:

- **Proper session-scoped surface gating:** `toolsets.py:74,142-148` keeps `desktop_ui` and `project` off `_HERMES_CORE_TOOLS`, and `tui_gateway/server.py:1994-2022` folds them in from session `platform == "desktop"` (not a backend env var), so remote/SSH/cloud desktops work correctly.
- **Serious browser-panel engineering:** Electron `<webview partition="persist:hermes-preview">` with isolated guest preload, trusted-click `_blank` handoff, pop-out bridge, annotate mode (element pick / crop → composer), console panel, DevTools, find-in-page, file-watch reload, and live agent driving (`desktop_preview`, `drive_preview`, `annotate_preview`).
- **Real developer-grade composer & gateway:** Persistent message queue with steer/park semantics, IME-safe rich editor, inline slash/skill palette, `@` path descent, clarify multi-question UI, approval card stack, AI commit message generator, PR checks chip in the composer work strip, Claude Code & Codex session import, native Skills Hub with mandatory pre-install security scan, and profile-isolated `config.yaml` writes with optimistic concurrency.

However, compared to a daily-driver coding agent like **Antigravity**, **Claude Code**, **Codex**, or **OpenCode**, there are **four classes of real gaps**:

1. **Silent correctness & invariant bugs** — including unconditional `reload.mcp { confirm: true }` (breaking prompt caching mid-conversation), a broken non-catalog plugin redirect, a dead Settings Import button outside `config:*`, Export/Reset ignoring the selected profile, dead diff view toggles, a fake Amend button, a hardcoded-commit Push button, a cosmetic-only `"Hard Cap ($)"`, and stale `open_preview` tool prompts.
2. **Closed-loop agent blind spots** — the agent cannot capture screenshots, read console logs, or inspect network requests in the docked desktop Browser panel; Plan Mode has no `.aro/plans/*.md` viewer/review/execute loop and mutates profile-wide approvals; `rollback.diff` and per-file rewind aren't surfaced in chat; and `FleetSection` lacks `SubagentSection`'s steer/interrupt/tail controls.
3. **Configuration, permissions & scoping gaps** — no granular per-tool/command/path/domain allow/ask/deny editor, no per-project config/MCP/skills scope layer (`.olyqa/`, `.mcp.json`), no per-MCP approval policies, no proxy/TLS settings, no update channel/auto-update toggles, no sanitized export, and 32+ backend `cli-config.yaml.example` keys missing from Desktop UI.
4. **Ecosystem & workspace ergonomics** — no in-app Plugin Catalog browser despite 417 local YAML manifests in `plugin-catalog/`, plain-text secret env/header inputs in the MCP add form, no ripgrep-backed workspace search or jump-to-line, no hunk-level staging/revert, no split terminals, no download manager on `persist:hermes-preview`, and no `@skill:` / `@mcp:` mentions or MCP prompts/resources/Apps (`ui://`) UI.

### Readiness Scorecard

| Dimension | Today | vs. Antigravity / Claude Code / Codex / OpenCode | Primary Blocker |
| --- | --- | --- | --- |
| **Core Composer, Queue & Streaming** | Strong | Competitive | Minor dead code, `AroSidebar` `Cmd/Ctrl+F` hijack, missing mode-cycle keybind |
| **Approvals, Permissions & Sandbox** | Partial | Behind | Coarse `approvals.mode` + raw allowlist; no allow/ask/deny rules matrix; container limits missing |
| **Plan Mode & Checkpoints / Rewind** | Partial | Behind | No `.aro/plans/*.md` review/execute UI; profile-wide plan mode; no `rollback.diff`/per-file rewind UI |
| **Settings & Configuration** | Broad, buggy seams | Behind | Orphaned model subpages, dead Import button, unscoped Export/Reset, 32+ missing backend keys |
| **Skills & Native Hub** | Strong | Mostly competitive | Missing New Skill UI, `nativeLocal`-only update/remove plan flow, no project scope badge |
| **MCP & Connectors** | Functional | Behind | Silent prompt-cache invalidation (`reload.mcp`), plain-text secret inputs, no per-server trust, no resources/prompts/Apps UI |
| **Plugins & Marketplace** | Partial | Behind | No local catalog UI over 417 `plugin-catalog/` YAMLs, broken redirect, Git-only install, no renderer sandbox |
| **Docked Browser & Agent-in-Loop** | Good foundation | Behind | Agent lacks screenshot/console/network access; no downloads/site-data UI; separate from headless `browser_*` |
| **Diffs, Review, Git & PR Workflow** | Partial | Behind | Dead split/wrap toggles, fake Amend, broken Push, no hunk staging, PR checks not shown in Review/Git panes |
| **Files, Search & Terminals** | Partial | Behind | JS-walk search (no `rg`, no jump-to-line), top-level-only tree filter, no split terminals or process stop button |
| **Subagents & Parallel Worktrees** | Partial | Behind | `FleetSection` lacks steer/interrupt/tail/failed filter; no compose-in-new-worktree flow |
| **Rules, Memory & Observability** | Partial | Behind | First-found-wins rules hide coexisting files; static memory card; no per-turn token/cache breakdown |

---

## Recently Landed & In-Flight Work (Not Double-Counted)

To keep this audit aligned with current repository state (as of `713db017`):

- **Merged #197** (*Pull request checks in the chat, plan first, and a visible next step*): `PrChecksChip` is wired in `apps/desktop/src/app/chat/composer/work-strip.tsx:106` and `hooks/use-next-step.ts`. The remaining gap is only in `ReviewShipBar` and `GitSection`, which do not consume `$prChecksByCwd`.
- **Merged #196** (*Chat panel: calm, honest working states*): Working-state presentation is already updated.
- **Merged #195** (*No usage-data question, and OLYQA wording everywhere*): Telemetry posture is intentionally opt-out/closed (`docs/adr/0012-telemetry-posture-none.md`).
- **Draft #202** (*Desktop: work in GitHub repositories without choosing a folder*): In progress — not listed as missing.
- **Open #199** (*Samjuniors hybrid security architecture & workflow*): Tracked separately.
- **Draft #198** (*Standalone offline Windows installer and MSIX*): Tracked separately.
- **Draft #193** (*Task status dots, agent phase glyph and silver startup mark*): In progress.

---

## Verified P0 Defects & Broken Wiring

Every item below was verified in source on `OLYQA` @ `713db017`.

| # | Area | Issue | Evidence |
| --- | --- | --- | --- |
| 1 | MCP / Cache | **Silent prompt-cache invalidation on every MCP mutation** — `silentReload()` unconditionally calls `reload.mcp` with `confirm: true`, bypassing `approvals.mcp_reload_confirm` and violating the core prompt-caching invariant (Skills and Toolsets correctly defer to new sessions). | `apps/desktop/src/app/capabilities/mcp/use-mcp-servers.ts:153` |
| 2 | Plugins | **Broken redirect after non-catalog plugin install** — navigates to `/settings?tab=plugins`, which no longer exists in `SETTINGS_VIEWS`. | `apps/desktop/src/app/settings/plugin-install-modal.tsx:335` |
| 3 | Plugins | **Hardcoded legacy path in install UI** — displays `~/.hermes/plugins/` / `~/.hermes/profiles/<p>/plugins/` instead of `~/.olyqa/...`. | `apps/desktop/src/app/settings/plugin-install-modal.tsx:188` |
| 4 | MCP | **Profile-scope leak in MCP Logs** — `McpLogPane` ignores the Capabilities view's scoped `profile` prop and reads only `$activeGatewayProfile`. | `apps/desktop/src/app/capabilities/mcp/mcp-logs.tsx:31-52` |
| 5 | Settings | **Orphaned Model subpages** — `fallbacks`, `auxiliary`, and `moa` are defined in `config-subpages.ts` but dropped from nav (`children: undefined`) when `config:model` merges with `providers`; `model-settings.tsx` has no internal sub-tab switcher. | `apps/desktop/src/app/settings/credential-navigation.ts:25-35`, `model-settings.tsx:985` |
| 6 | Settings | **Dead Import button outside `config:*` tabs** — footer calls `importInputRef.current?.click()`, but the `<input type="file">` only mounts inside `config-settings.tsx`. | `apps/desktop/src/app/settings/index.tsx:200,551`, `config-settings.tsx:481` |
| 7 | Settings | **Export & Reset ignore the "Applies to" profile scope** — `exportConfig` and `resetConfig` call `getHermesConfigRecord()` / `saveHermesConfig()` with no profile scope while editing `$settingsRequestProfile`. | `apps/desktop/src/app/settings/index.tsx:214,239` |
| 8 | Settings | **Unreachable `AroCloudGatewaySection`** — gated on `!(embedded || standalone)`, but `resolveSettingsSubpage('gateway', ...)` always resolves a non-`undefined` subpage, so `standalone` is always `true`. | `apps/desktop/src/app/settings/gateway-settings.tsx:194,1512-1516` |
| 9 | Settings | **`AroSavedSafetyOverview` drops `plan` and `accept_edits`** — only maps `manual`, `smart`, and `off`; the other two valid modes fall through to `"Not specified in this profile"`. | `apps/desktop/src/app/settings/saved-safety-overview.tsx:23-28` |
| 10 | Settings / Cost | **Cosmetic-only `"Hard Cap ($)"` / `"Hard stop"`** — `$aroBudgetLimits` / `hardLimitUsd` only colors progress bars; no runtime guard stops execution. | `apps/desktop/src/app/settings/billing/aro-cost-dashboard.tsx:194`, `apps/desktop/src/aro/CostHud.tsx:272`, `apps/desktop/src/aro/cost-hud.ts` |
| 11 | Review / Git | **Dead `diffMode` (`unified`/`split`) and `wrapText` toggles** — toggled in local state inside the `...` menu, never passed to `<FileDiffPanel>`. | `apps/desktop/src/app/right-sidebar/review/index.tsx:130-131,311-321` |
| 12 | Review / Git | **Broken `handlePush` and fake `handleAmend`** — `handlePush` always commits with hardcoded message `'Push branch updates'`; `handleAmend` only prefills `'amend: update previous commit'`, and `reviewCommit` has no `--amend` flag. | `apps/desktop/src/app/right-sidebar/review/index.tsx:180-185`, `review/ship-bar.tsx:58-64`, `electron/git-review-ops.ts:518` |
| 13 | Review / Git | **Dead Review tree-view filter button** — renders `<Codicon name="filter" />` with no `onClick`, never toggling `$reviewTreeMode`. | `apps/desktop/src/app/right-sidebar/review/index.tsx:567-571` |
| 14 | Agent Tools | **Stale `open_preview` tool hints** — error strings tell models to call removed `open_preview` instead of `desktop_preview(action='open')`. | `tools/drive_preview_tool.py:59`, `tools/annotate_preview_tool.py:44`, `tools/read_preview_tool.py:23`, `tui_gateway/server.py:1499` |
| 15 | Agent Tools | **`apply_layout` missing from `TOOLSETS["desktop_ui"]`** — registered with `toolset="desktop_ui"`, omitted from the toolset definition. | `tools/apply_layout_tool.py:47-50`, `toolsets.py:142-148` |
| 16 | Shortcuts | **Global `Cmd/Ctrl+F` hijack in `AroSidebar`** — raw `window` keydown listener intercepts `meta/ctrl+f` without checking `shiftKey` or `contentEditable`, bypassing the keybind registry. | `apps/desktop/src/aro/AroSidebar.tsx:654-670` |
| 17 | Trust | **`untrustFolder()` does not sync to backend** — `trustFolder()` calls `config.set` for `lsp.trusted_workspaces`, whereas `untrustFolder()` only updates local storage. | `apps/desktop/src/aro/folder-trust.ts:54-99` |

---

## A. Settings & Configuration Audit

### What Exists Today

Progressive-disclosure navigation (`apps/desktop/src/app/settings/contextual-navigation.ts:13-62`):
- **Primary:** `overview`, `config:model` (+ `providers`), `config:appearance`, `config:workspace`, `config:safety`, `config:memory`, `billing`, `keys` (+ `vault`), `notifications`, `about`.
- **More settings:** `config:chat`, `config:browser`, `config:voice`, `config:advanced`, `gateway`, `keybinds`, `sessions`.
- **Solid foundations:** `WeakMap`-bound config read origins (`api/config.ts`), conditional optimistic writes (`expected_fields`), autosave diffing with empty-`toolsets` guard, validated import parser (`MAX_ARO_CONFIG_IMPORT_BYTES`, prototype-pollution checks), encrypted Vault integration (Bitwarden/1Password), and adjacent `profiles/` (`SOUL.md` editor) and `messaging/` views.

### Additional Verified Issues

- **Dead code:** `MarketplaceThemeResults` (145 lines in `appearance-settings.tsx:203-348`) is defined and never rendered.
- **Non-reactive flag reads:** `$localModelsEnabled.get()` called directly inside render/`useMemo` in `settings/index.tsx:348` and `providers-settings.tsx:211,600` (unlike `useStore($localModelsEnabled)` in `settings-overview.tsx:79`).
- **Keybind conflict bug:** `store/keybinds.ts:154` (`conflictsFor`) compares raw combo strings instead of `canonicalizeCombo(combo)` (used by `$comboIndex` at line 103), so `ctrl+b` vs `mod+b` conflicts go unwarned.
- **Search gaps:** `billing`, `providers`, `keys`, and `vault` lack `SETTINGS_MANIFEST` entries.
- **Subpage inconsistency:** `config:browser` renders both subpages together when `?page=` is omitted (`subpages.ts:138-140`), unlike every other `config:*` section.
- **Incomplete i18n:** Hardcoded English strings remain across `settings-overview.tsx`, `settings/index.tsx`, `billing/aro-plan-section.tsx`, `billing/aro-cost-dashboard.tsx`, `aro/AroDeveloperSettings.tsx`, `aro/AroWorkspaceGitSettings.tsx`, and `companion-presentation-settings.tsx` (also flagged in [`docs/design/ARO-SETTINGS-FINAL-UX-CANDIDATE.md`](../../docs/design/ARO-SETTINGS-FINAL-UX-CANDIDATE.md)).
- **Feature-flagged/static stubs:** `FEATURE_BILLING_INVOICES = false` (`billing/index.tsx:61,604`); `shared-metrics-settings.tsx` is a static single-paragraph notice.

### Backend Config Keys Missing from Desktop UI (vs `cli-config.yaml.example`)

32+ keys exist in the backend config schema without Desktop controls:
- **Sandbox / container limits:** `terminal.container_cpu`, `terminal.container_memory`, `terminal.container_disk`, `terminal.container_persistent`, `terminal.docker_mount_cwd_to_workspace`, `terminal.home_mode`, `terminal.lifetime_seconds`.
- **Guardrails & caching:** `tool_loop_guardrails.{warnings_enabled,hard_stop_enabled,warn_after,hard_stop_after}`, `prompt_caching.cache_ttl`, `streaming.enabled`.
- **Context / compression tuning:** `compression.{min_tail_user_messages,idle_compact_after_seconds,proactive_prune_*,max_attempts,protect_first_n,checkpoint_required,progress_notices,codex_responses_*}`.
- **Execution limits:** `code_execution.{timeout,max_tool_calls}`.
- **Agent & workflow:** `agent.{reasoning_overrides,fast_auto_seconds}`, `worktree`, `worktree_sync`, `skills.creation_nudge_interval`, `attachments.storage`, `database.journal_mode`, `kanban.*`, `cron.*`, `lsp.*`, `wake_word`, `human_delay`, `telemetry`, `max_concurrent_sessions`, `group_sessions_per_user`, `provider_routing`, `key_cmd`, `tirith`.

### Major Missing Categories vs Benchmarks

- **Granular permission rules editor** — Claude Code (`allow`/`ask`/`deny` for Bash/Edit/WebFetch), Codex (sandbox modes + network toggle + command rules), Antigravity (terminal auto-exec + allow/deny + browser domain allowlist), OpenCode (per-tool `allow`/`ask`/`deny`). OLYQA only has a coarse `approvals.mode` dropdown + generic comma/JSON `command_allowlist` (`config-field.tsx:191-215`).
- **Per-project / repo-scoped settings layer** — global + profile only; no `.olyqa/settings.json` precedence model with source badges (`Global` → `Profile` → `Project`).
- **Network / proxy / TLS settings** — no app-level `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` or request-timeout UI.
- **Update channel & auto-update toggles** — no stable/beta/nightly selector, auto-check interval, or auto-download toggle in `about-settings.tsx`.
- **Sanitized config export & data retention** — raw export warns about secrets but cannot strip them; retention only covers `sessions.auto_archive_days`.
- **Keybind power features** — single-chord capture only (no multi-chord sequences, secondary bindings, JSON import/export, or conflict auto-resolution).
- **Editor/diff & notification ergonomics** — no tab size, word wrap, line numbers, font ligatures, diff layout default, or "notify only when unfocused" / quiet-hours toggle.

---

## B. Plugins, Capabilities, Skills, MCP, Toolsets & Connectors Audit

### What Exists Today

- **Capabilities Shell** (`apps/desktop/src/app/capabilities/`): 4-tab view (`skills`, `toolsets`, `connectors`, `plugins`) with `?tab=` routing, embedded Bot Mode support, profile/connection scope selector, search, refresh hotkey.
- **Skills** (`skills/`): Installed list with provenance tags, usage sort, bulk toggles, `SKILL.md` viewer/editor/archive, official optional-skills catalog, and native **Skills Hub** (`embedded-hub-picker.tsx`) with preview and mandatory pre-install security scan (`policy === 'allow'`).
- **Toolsets** (`toolsets/`): Master-detail toggles, usage counts, embedded panels for `computer_use`, `browser` real-profile consent, `terminal` backend, `vision`, and `ToolsetConfigPanel`.
- **Connectors / MCP** (`connectors/`, `mcp/`): Unified directory merging local `mcp_servers`, bundled catalog, plugin-declared servers, and hosted connectors; structured stdio/HTTP form, JSON import, raw `mcp.json` editor, per-tool toggles, TTL-cached probes, log tail, and Electron loopback OAuth relay (`electron/mcp-oauth-callback-ipc.ts`).
- **Plugins** (`plugins/`, `contrib/`, `sdk/`): Unified Desktop + Agent plugin table, inline `config_schema` form, catalog SHA update with capability-widening consent, Git install modal (`electron/desktop-plugin-install.ts` with sparse checkout and 40-hex commit pinning). Bundled plugins: `hermes-bots`, `kanban`, and `hello-runtime` fixture. `electron/vscode-marketplace.ts` extracts **color themes only** (`.vsix` `contributes.themes`).

### Additional Verified Issues & Security Gaps

- **No in-app Plugin Catalog browser:** Repo root `plugin-catalog/` ships **417** curated YAML manifests, yet `src/lib/plugin-catalog.ts:16-18` hardcodes `https://hermes-agent.nousresearch.com` and `plugins-tab.tsx` provides no catalog browsing/search UI.
- **Direct-stdio parity gap in Skills Hub:** Bulk "Update all" and individual "Review update / Review removal" buttons are gated on `nativeLocal` (`embedded-hub-picker.tsx:194-205,239-242`).
- **Stale iframe comment:** `capabilities/index.tsx:66` still comments `// Keep the docs iframe alive after the first Skills visit.` even though `EmbeddedHubPicker` is native.
- **Silent probe dependency bug:** `use-mcp-probes.ts:70-85` suppresses `react-hooks/exhaustive-deps` and depends only on `[servers]`, skipping re-probe when `scopeProfileKey` changes with the same array reference.
- **Unexposed backend endpoints:** `POST /api/skills` (`aro_cli/web_routers/skills.py:418` — no "New Skill" UI), `PUT /api/tools/toolsets/{name}/env` (`aro_cli/web_routers/tools.py:574`), and `getMcpCatalog(..., detectApps = true)` (only called during onboarding, not in Connectors directory).
- **Plain-text secret inputs:** `add-server-form.tsx:297-325` renders env var values and custom `Authorization` headers without `type="password"` or redaction/status indicators.
- **No runtime sandbox for desktop plugins:** `contrib/runtime-loader.ts:22-33` documents that desktop plugin JS executes in the renderer realm with full app authority (`host.request`, `ctx.rest`, DOM, storage).
- **Git-only plugin install:** No local folder, zip/tarball, or `.mcpb` install flow, and no check-for-updates / switch-ref UI for custom Git plugins.
- **Hosted connector coupling:** `connectors-tab.tsx` prompts Nous Portal auth/free-tier sign-in for hosted connectors rather than an OLYQA-owned connector registry.

### Gaps vs Benchmarks

- **Per-MCP-server & per-tool approval policies** (`Ask` / `Allow` / `Deny`, read-only hint awareness).
- **Project/Workspace vs Profile vs Global scoping** (`.mcp.json`, `.claude/skills/`, `.agents/skills/`, workspace trust gate before enabling project MCPs/plugins).
- **In-chat discoverability:** `@skill:` and `@mcp:` mentions are missing from `use-at-completions.ts`; MCP **prompts & resources** are counted during probes but never browsable/insertable in chat; no composer/header **MCP health chip** with expired-auth quick reconnect.
- **Next-gen MCP spec support:** No MCP Apps (`ui://` sandboxed widgets) or MCP `elicitation/create` inline form support.
- **Diagnostics & token budgeting:** No persistent MCP connection health dashboard (latency, reconnect, structured error taxonomy, exportable logs) or visible per-server token budget rollup.
- **Clear VS Code Themes labeling:** Ensure users do not mistake theme-only `vscode-marketplace.ts` for a full extension marketplace.

---

## C. Browser, Preview, Artifacts & Right Side Panels Audit

### What Exists Today

- **Right Sidebar Tabs** (`apps/desktop/src/app/right-sidebar/index.tsx`): `overview`, `changes`, `terminal`, `files`, `search`, `plan`, `context`, `sources`, `git`, `fleet`, `threads` (autopilot), `launchpad` (plus unreachable legacy `browser`).
- **Docked Preview / Browser** (`preview-tile.tsx`, `right-rail/preview-pane.tsx`, `preview-browser-bar.tsx`): `<webview partition="persist:hermes-preview">`, back/forward/reload, address bar, DevTools, find-in-page, zoom (25–300%), CSS `max-width` viewport presets (`full` / `768px` / `390px`), PNG capture download, console panel (send selected logs to composer), **Annotate mode** (element pick / area crop + pins → composer), pop-out window bridge, file-watch reload.
- **Agent-to-Panel Tools:** `desktop_preview` (`open`/`close`/`read`), `drive_preview` (`elements`/`click`/`hover`/`type`/`scroll`/`press`/`strobe`/`back`/`forward`/`reload`), `annotate_preview` (`add`/`hold`/`remove`/`clear`), `read_terminal` / `close_terminal`.
- **File Viewer/Editor & Artifacts:** Shiki source viewer, Markdown/HTML/SVG previews, inline `CodeEditor` editing, diff-vs-HEAD toggle, live `<iframe sandbox="allow-scripts">` artifact preview with version stepper, plus cross-session `/artifacts` index.

### Additional Verified Issues

- **Separate browser stacks & misleading dialog:** Headless `browser_*` tools share zero cookies, auth, tabs, or viewport with `persist:hermes-preview`, yet `RealProfileConsentDialog` mounts inside `PreviewPane` (`preview-pane.tsx:1619`) while toggling `browser.use_real_profile` for the *other* backend stack.
- **No download manager on `persist:hermes-preview`:** `will-download` is only attached to `session.defaultSession` (`electron/main.ts:7386`).
- **Legacy duplicate browser:** `right-sidebar/browser-section.tsx` (`AroBrowserPreview`) is dropped from `VALID_SECTIONS` (`store.ts:59-60`) but still imported and rendered in `right-sidebar/index.tsx:61,560`.
- **Workspace search limitations:** `adapters/code-search.ts` runs a renderer-side JS file walk (case-insensitive substring only; caps: 2,500 files, 512 KB/file, 60 hits; fixed extension regex). Clicking a hit calls `onPreviewFile(hit.path)` and discards `hit.line` (`search-section.tsx:187`).
- **File tree filter bug:** `FilesystemTab` `fileFilter` only filters top-level `data` entries, not nested loaded children (`right-sidebar/index.tsx:621-626`).
- **No terminal split / process stop controls:** `TerminalSection` supports multi-tab PTY + read-only `agent` mirror tabs (hiding the tab bar with 1 tab), with no horizontal/vertical split, generic Run toolbar button, or Kill/Restart button for agent background processes.
- **ADR 0027 unfinished browser items:** `window.print()` is stubbed (`preview-pane.tsx:212`); no clear-site-data/cookies/history/extension UI; device presets constrain CSS `max-width` only (no DPR/UA/touch emulation).
- **Main-process hardening note:** `will-attach-webview` (`electron/main.ts:14106-14120`) enforces `partition`, `preload`, `nodeIntegration=false`, `nodeIntegrationInSubFrames=false`, and `contextIsolation=true`, but does not explicitly re-assert `webPreferences.sandbox = true`.
- **Minor dead/unfinished UI:** Unused `backgroundTasksCount` (`right-sidebar/index.tsx:184`) and `selectedFile` (`review/index.tsx:141`); `plan-section.tsx:149` expands to show only `Parent task: #id`; `$prChecksByCwd` is wired in composer `WorkStrip` but not in `ReviewShipBar` or `GitSection`.

### Gaps vs Benchmarks

- **Agent visual & runtime observability in the docked browser:** Add `screenshot` (reusing `capturePreviewContents`), `console` (reading `previewConsoleState.$logs`), and `network` (via `webRequest` or CDP on `persist:hermes-preview`), plus `eval` / `wait` / `select` actions to `desktop_preview` / `drive_preview`.
- **Hunk/line-level staging, unstaging, and discard** in `review/index.tsx` (`electron/git-review-ops.ts:461-492` is file-level/all only).
- **Ripgrep-backed search** with regex, case sensitivity, whole-word, globs, and line-accurate jump.
- **Full Git panel** (`git-section.tsx`): branch list/checkout/create/delete, stash, commit log/graph, fetch/pull/rebase.
- **Interactive current-session Artifacts tab** in the right sidebar for side-by-side HTML/React/SVG/Mermaid preview and editing.
- **Unified browser posture:** Either share cookies/CDP between Electron preview and `browser_*` (so the agent can inspect logged-in tabs) or explicitly separate them and relocate `RealProfileConsentDialog`.

---

## D. Core Agent UX, Composer, Multi-Agent & Shell Audit

### What Exists Today

- **Composer:** Custom undo/redo rich editor, URL/path paste-to-chip, large-paste `.txt` conversion, image paste (incl. WSL2), screenshot capture, drag-drop, slash palette (`commands.catalog` + `complete.slash` + offline fallback), `@` mentions (`@file/@folder/@url/@image/@tool/@git/@diff/@staged` + plugin handles), persistent queue with steer/park semantics, 5-mode `ApprovalModePill` + session `yolo`, context ring, `WorkStrip` (`cost_usd`, duration, `PrChecksChip`), next-step ghost completion, voice dictation/VAD/wake-word.
- **Transcript & Recovery:** Shiki unified diffs, ANSI stdout/stderr split, collapsible technical payload mode, stacked `CardStack` approvals (Once / Session / Always / Deny), multi-question `clarify` form, `delegate` fan-out card, structured `errorSurface` recovery + scheduled retry countdown, transcript-only rewind/regenerate/branch.
- **Shell & Multi-Agent:** Multi-window, session tabs/tiles, pane splits, floating `hud/`, global `quick-entry/`, `cmdk` command palette, Command Center (Sessions, System/Logs, Usage 7/30/90d, Maintenance), `cron/`, `webhooks/`, `agents/` delegation tree, `starmap/`, `session-import/` (Claude Code + Codex), global worktree dialog.
- **Instruction discovery:** First-found-wins mutually exclusive order (`.hermes.md`/`HERMES.md` → `AGENTS.md`/`AGENTS.override.md` → `CLAUDE.md` → `.cursorrules`/`.cursor/rules/*.mdc`), injection-scanned, plus project skills in `<root>/.hermes/skills` and `<root>/.agents/skills`.

### Additional Verified Issues

- **Plan Mode gaps:** Backend asks the agent to write `.aro/plans/*.md` (`tools/plan_mode.py`) and blocks non-allowlisted tools (including `todo` and read-only git checks). Desktop `PlanSection` only displays `$todosBySession` — no plan file discovery, markdown viewer, inline comments, or "Approve & Execute" button. Furthermore, `ApprovalModePill` writes **profile-scoped** `approvals.mode`, so enabling Plan mode in one chat flips all parallel chats/worktrees in that profile.
- **Checkpoint / Rewind UI gap:** `overview-section.tsx:84,128` exposes `useAroCheckpoints` and whole-snapshot `rollback.restore`, but `rollback.diff` has zero callers (no preview before restoring), per-file restore is unexposed, and `useAroTranscript().checkpoints` is unconsumed in chat (no transcript-level *"Rewind conversation / files / both"* like Claude Code `/rewind` / Esc-Esc).
- **`FleetSection` vs `SubagentSection` drift:** Composer `SubagentSection` supports steer, interrupt, and 2s-polled `subagent.tail` transcripts; right-sidebar `FleetSection` lacks all three, lacks a `failed` filter chip (despite displaying `{failedCount} failed`), and reads primary `$activeSessionId` instead of focused split-tile context (same scoping bug in `PlanSection`).
- **Dead composer/header code:** Unreachable `AroRepoBar` (`isAro && !isAro` at `composer/index.tsx:1786`), ~400-line dead `ProjectPickerControl` in OLYQA mode (`composer/index.tsx:1857`), missing `onArchive`/`onBranch` and unused vars in `session-header.tsx`, `CodingStatusRow` routing `onConvertBranch` to `startBranch(undefined)` (`coding-row.tsx:183-188`), and hidden fallback if `aroMenu` is absent (`composer/index.tsx:1324,1783`).
- **Silent `write_file` cards after reload:** `components/assistant-ui/tool/fallback.tsx:591-598` returns `null` for completed edits without an inline diff, hiding file-creation entries after reload.
- **Sidebar drift & search limits:** `AroSidebar` only filters in-memory `$sessions` (not `searchSessions` RPC like the legacy sidebar); neither sidebar offers bulk multi-select archive/delete/pin/move.
- **Static Agent Memory card:** `context-section.tsx:167-177` renders a hardcoded paragraph instead of live entries, counts, or edit/forget actions.
- **First-found-wins context rules:** Repos with both `AGENTS.md` and `CLAUDE.md` / `.cursor/rules/*.mdc` silently shadow the latter; no `.agents/rules/` discovery exists yet.
- **Per-turn cost/cache transparency:** Total session cost is in `WorkStrip` and aggregates in Command Center, but individual assistant turns do not display per-turn tokens, cost, or prompt-cache hit savings.
- **Missing mode-cycle shortcut:** `lib/keybinds/actions.ts` has no `composer.switchMode` (e.g., `Shift+Tab` to cycle `plan` / `accept_edits` / `smart` / `manual`).
- **Session import scope:** Currently supports Claude Code and Codex; OpenCode / Cursor / Antigravity imports are absent.

---

## Prioritized Remediation Roadmap

### P0 — Fix Trust, Cache & Broken Controls (Small, Isolated PRs)
1. **Defer MCP prompt-cache invalidation** (`use-mcp-servers.ts:153`): default MCP mutations to deferred reload with explicit opt-in *"Apply now (rebuilds prompt cache)"*, honoring `approvals.mcp_reload_confirm`.
2. **Fix Settings broken seams**: restore `fallbacks`/`auxiliary`/`moa` navigation, hoist `importInputRef` `<input>` to `SettingsView`, scope Export/Reset to `$settingsRequestProfile`, fix `AroCloudGatewaySection` `standalone` condition, map `plan`/`accept_edits` in `AroSavedSafetyOverview`, relabel or enforce `hardLimitUsd`, and canonicalize `conflictsFor`.
3. **Fix Plugins & MCP quick bugs**: route `plugin-install-modal.tsx:335` to `/capabilities?tab=plugins`, replace `~/.hermes/plugins/` display text, pass scoped `profile` to `McpLogPane`, mask secret inputs in `add-server-form.tsx`, and fix `useMcpProbes` deps.
4. **Fix Review/Git broken controls**: wire `diffMode`/`wrapText` into `FileDiffPanel` (or remove dead toggles), implement real `--amend` and plain `git push`, wire `$reviewTreeMode` filter button, and show `$prChecksByCwd` in `ReviewShipBar`/`GitSection`.
5. **Fix agent tool definitions & trust/shortcut bugs**: replace stale `open_preview` strings, add `apply_layout` to `TOOLSETS["desktop_ui"]`, sync `untrustFolder()` to backend, and move `AroSidebar` `Cmd/Ctrl+F` into the keybind registry.
6. **Close the docked-browser agent loop**: add `screenshot`, `console`, and `network` inspection (plus `eval`/`wait`/`select`) to `desktop_preview`/`drive_preview`.

### P1 — Parity with Daily-Driver Desktop Agents
7. **Plan Mode review & execution loop**: session-scoped `plan`/`approvals.mode`, read-only `todo`/git inspection in `plan_mode.py`, and `.aro/plans/*.md` viewer with comments + *Approve & Execute* in `PlanSection`.
8. **Full Checkpoints / Rewind UX**: wire `rollback.diff` preview, per-file restore, and transcript-level *"Rewind conversation / files / both"*.
9. **Granular Permissions & Sandbox UI**: structured `allow`/`ask`/`deny` rule editor (tools, command prefixes, paths, browser domains) plus container CPU/RAM/disk/mount/`home_mode` controls in Settings.
10. **Native Plugin Catalog browser**: expose the 417 local `plugin-catalog/` YAML manifests with search, category filter, capability preview, and pinned-SHA install (removing hardcoded `hermes-agent.nousresearch.com`).
11. **Project-level scoping (`Global → Profile → Project`)**: settings overrides, project-scoped MCP/skills/plugins with workspace trust gate, and source badges.
12. **Ripgrep search, hunk staging & unified Fleet**: backend `rg` search with jump-to-line; hunk/line staging and discard in Review; bring steer/interrupt/`subagent.tail`/`failed` filter/tile-scope to `FleetSection`; recursive file-tree filtering; split terminals + stop/restart controls.
13. **In-chat capability discovery & Browser basics**: add `@skill:`/`@mcp:` mentions, MCP prompts/resources browsing, composer MCP health chip; attach `will-download` + site-data/cookies UI to `persist:hermes-preview`; reconcile or relocate `RealProfileConsentDialog`.
14. **Settings parity essentials**: proxy/TLS config, update channel/auto-update toggles, `tool_loop_guardrails.*` / `prompt_caching.cache_ttl` / `streaming.enabled` / `worktree` / `code_execution.*`, uniform Skills Hub plan/confirm flow across transports, `New Skill` UI, local folder/zip plugin install, and parallel worktree quick-launch.

### P2 — Depth, Polish & Hygiene
15. **Layered rules & memory UX**: additive `.agents/rules/` + coexisting rule file display with open-in-editor; live Agent Memory entries/edit/forget in `ContextSection`.
16. **Observability & ergonomics**: per-turn token/cost/cache-hit display; `composer.switchMode` (`Shift+Tab`) keybind; full-text `AroSidebar` search + bulk session actions; per-session interactive Artifacts tab; `git-section.tsx` branch/stash/log/pull UI; `write_file` reload persistence.
17. **Ecosystem & safety hardening**: MCP Apps (`ui://`) & elicitation UI; desktop plugin capability permissions/sandboxing; explicit `webPreferences.sandbox = true` in `will-attach-webview`; true Chromium device emulation; print-to-PDF.
18. **Cleanup & i18n**: remove dead `browser-section.tsx`, `MarketplaceThemeResults`, `AroRepoBar`, `ProjectPickerControl`, and unused vars; switch `$localModelsEnabled.get()` to `useStore`; complete i18n; add sanitized config export and retention/cleanup controls; expand `session-import/` beyond Claude Code & Codex.

---

## Verification Scope & Limitations

- **Verified:** Static source inspection across `apps/desktop/src/`, `apps/desktop/electron/`, `toolsets.py`, `tools/`, `tui_gateway/`, `aro_cli/web_routers/`, `agent/`, and `plugin-catalog/` at `713db017`, plus cross-checking key defect lines and recent PRs (#183–#202).
- **Not verified in this audit:** Live Electron runtime behavior, Windows/macOS/Linux installer flows, real voice/microphone round-trips, OAuth flows against live third-party providers, remote SSH/Cloud multi-profile multiplex sessions, or frame-time performance under large transcripts. Pair each P0/P1 fix PR with targeted invariant tests and live checks per [`apps/desktop/AGENTS.md`](./AGENTS.md).
