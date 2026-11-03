# Cross-surface interactive reconnect & approval acceptance - 2026-11-03

Baseline: `codex/notion-roadmap-continuation` @ `0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce`; Windows 11.
Preserved existing uncommitted work across Settings, onboarding, and capability audits.

## Verification & Findings

Executed end-to-end interactive reconnect and cross-surface approval verification across Desktop, Web, CLI, TUI, and headless ACP contracts:

1. **Desktop Real Electron Interactive Reconnect & Denial (`e2e/codex-session-recovery.spec.ts`)**:
   - Tested against live Electron app with scripted local provider and TCP proxy.
   - Stream drop: TCP proxy dropped all active sockets mid-stream (`proxy.dropAll()`); WebSocket client auto-reconnected (`ws.sockets` increased), resumed stream without duplicate text or corrupted role alternation, and survived subsequent page reload.
   - Interactive Command Approval: Gated terminal command (`rm -rf`) triggered interactive approval card (`[data-approval-deny]`); clicking deny settled the turn, preserved the filesystem victim (`fs.existsSync(victim) === true`), recorded rejection in transcript (`denied|rejected|not approved`), and maintained Codex shell state.
   - Result: **1 passed, exit 0, 15.8s**.
2. **Interactive Clarify Tool Multi-Question Batching (`e2e/batch-clarify.spec.ts`)**:
   - Verified interactive clarify card mounting once without duplication (`data-clarify-batch`).
   - Verified single and multi-question completion via per-question locks.
   - Result: **2 passed, exit 0, 29.1s**.
3. **Cross-Surface Backend Approval & Reconnect Battery (10 test files)**:
   - Web: `tests/hermes_cli/test_web_server_approvals_broadcast.py` (12 passed) - REST/WS approval broadcast.
   - CLI / TUI: `tests/hermes_cli/test_approval_transport.py` (23 passed) - transport abstraction.
   - Gateway / Session: `tests/tui_gateway/test_approval_cancelled_on_reap.py` (9 passed) - cancellation on session eviction/reap.
   - Parity & Safety: `tests/tools/test_approval_mode_parity.py` (6 passed), `tests/tools/test_approval_outcome_parity.py` (1 passed), `tests/tools/test_approval_cancelled_attribution.py` (5 passed), `tests/tools/test_approval_windows.py` (48 passed).
   - Headless / ACP: `tests/acp_adapter/test_approval_isolation.py` (4 passed) - isolated approvals for editor clients.
   - Reconnect: `tests/gateway/test_reconnect_attention_profile_scope.py` (2 passed), `tests/hermes_cli/test_web_server_pty_reconnect.py` (5 passed/skipped on win32 posix).
   - Result: **110 passed, 0 failed, 5 host-skipped in 26.5s**.

## Conclusion

Current-source Desktop, Web, CLI, TUI, and headless ACP surfaces maintain complete parity and invariant safety for interactive approvals, cancellation settlement, and stream reconnection under real drops. Zero missing seams demonstrated.

