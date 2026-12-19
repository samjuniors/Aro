# web/ + aro_cli/web_routers/ — the dashboard (`olyqa dashboard` → `/chat`)

Applies on top of the root `AGENTS.md`. Backend routers: `aro_cli/web_routers/*.py`, one file per
dashboard surface, mounted by `aro_cli/web_server.py` (+ `aro_cli/web_server_*.py` siblings). Frontend:
`web/src/`. Shared JSON-RPC/WS client: `apps/shared` (`@hermes/shared`), also used by the desktop.

## The dashboard embeds the REAL `olyqa --tui` — not a rewrite

`aro_cli/pty_bridge.py` / `aro_cli/win_pty_bridge.py`, selected by `aro_cli/web_server_chat.py` for the `/api/pty` route in `aro_cli/web_routers/chat_ws.py`:

- `web/src/pages/ChatPage.tsx` mounts xterm.js `Terminal` with the WebGL renderer, `@xterm/addon-fit`
  (container-driven resize) and `@xterm/addon-unicode11` (wide-character widths).
- `/api/pty?token=…` upgrades to a WebSocket; auth uses the same ephemeral `_SESSION_TOKEN` as REST,
  passed as a query param because browsers cannot set `Authorization` on a WS upgrade.
- The server spawns the same `olyqa --tui` command. POSIX uses `ptyprocess`; native Windows uses the
  `pywinpty` ConPTY bridge (`aro_cli/win_pty_bridge.py`).
- Frames are raw PTY bytes each way. Resize uses `TIOCSWINSZ` on POSIX and the ConPTY resize API
  on native Windows.

**Do not re-implement the primary chat experience in React.** Transcript, composer/input flow
(including slash-command behaviour), and the PTY-backed terminal belong to the embedded TUI; anything
added to Ink shows up here automatically. If you are rebuilding the transcript or composer for the
dashboard, stop and extend Ink (`tui_gateway/AGENTS.md`).

**Structured React UI around the TUI is fine when it is not a second chat surface.** Sidebar
widgets, inspectors, summaries, status panels (`ChatSidebar`, `ModelPickerDialog`, `ToolCall`)
complement the embedded TUI. Keep their state independent of the PTY child's session and surface
their failures non-destructively so the terminal pane keeps working.

## `dashboard` vs `serve`

`dashboard` and `serve` share `cmd_dashboard` / `start_server` but are independent surfaces — neither
launches the other. `serve` is the headless backend the desktop app spawns (`headless_backend=True`:
`cmd_dashboard` skips `_build_web_ui` and exports `HERMES_SERVE_HEADLESS=1` so `mount_spa()`
disables the SPA even if a stray `web_dist/` exists — only JSON-RPC/WS/API is reachable). The
desktop has no build/runtime dependency on this frontend. Details: `apps/desktop/src/AGENTS.md`.

## Rules

- Auth: every new REST route and WS endpoint uses the same session token; never a second scheme.
- Routers are one-file-per-surface; a new surface is a new `aro_cli/web_routers/<surface>.py`, not a growing
  `aro_cli/web_server.py`.
- Tests: Python in `tests/aro_cli/` (routers, pty bridge); JS in the `web/` vitest suite. Python
  tests must not assert about `package.json` / `.tsx` sources (root testing rules). Root TypeScript
  style rules apply.
