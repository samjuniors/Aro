# Memory-provider and terminal-backend acceptance - 2026-11-02

Baseline: 0c9d610b9c3c29fbf9da1ccefc26f4a3a8ca88ce, native Windows.
Branch: codex/notion-roadmap-continuation; existing owner changes preserved.
Scope: two remaining Settings inventory rows, existing mechanisms and local acceptance.
Remote G0 remains HOLD by the owner's explicit deferral; no account/protection changes.

## Verified consumer paths
memory.provider:
- web_server_config.py:31-48 and :349-357 discover options without importing provider
  runtimes and preserve a configured missing provider in the dropdown.
- Settings memory/provider-config-panel.tsx and provider-config-modal.tsx ->
  api/system.ts:60-76 -> GET/PUT /api/memory/providers/{name}/config?surface=declared.
- web_routers/memory_providers.py:509-526,552-580 dispatch via scoped_to_thread;
  :174-178 preserve unrelated flat JSON fields; :134-144 store secrets separately;
  :308-316 activate the selected provider under the owning profile.
- plugins/memory/__init__.py discovers bundled/user/opt-in project/entry-point sources
  with documented first-source precedence; schema cache is keyed by actual path.
- agent/agent_init.py:1362-1402 loads non-core providers, checks availability, initializes
  with owning home/session context, and injects provider tools. Built-in blank selection
  remains opt-out; no duplicate manager or memory database is needed.

terminal.backend:
- TerminalBackendPanel -> api/toolsets.ts:112-128 capabilityScoped profile transport ->
  GET /api/tools/terminal/backends and PUT /api/tools/terminal/backend.
- web_routers/tools.py:635-687 resolves current rows/probes under profile scope, validates
  the requested backend and persists with config_write_scope. A configured backend that
  needs setup remains a legitimate choice; readiness is guidance, not forced local fallback.
- Generic config persistence also writes terminal.backend. config.py:2205 bridges terminal
  config to internal env; tools/terminal_scope.py supplies context-local terminal policy.
- terminal_tool.py:618-662 refuses to rebridge a secondary profile into process env;
  :714 onward consumes the scoped backend/cwd/config. Plugin backends extend the existing
  agent/terminal_env_registry.py. No replacement registry or env flag was added.

## Existing contracts rerun
Mandatory runner (two workers, retries disabled, -p no:cacheprovider):
scripts/run_tests.sh tests/plugins/memory/test_config_schema.py tests/plugins/memory/test_discovery_sources.py tests/plugins/memory/test_disabled_provider_not_loaded.py tests/plugins/memory/test_provider_threads_inherit_profile.py tests/agent/test_memory_provider_init.py tests/tools/test_terminal_scope_multiplex.py tests/tools/test_terminal_env_bridge.py tests/tools/test_terminal_config_env_sync.py tests/tools/test_terminal_backend_unavailable_reason.py tests/hermes_cli/test_terminal_bridge_profile_scope.py -j 2 --file-retries 0 -p no:cacheprovider
PASS: 54 tests / 10 files; no failures/skips; exit 0; 34.9s.
Log: .cache/roadmap-provider-terminal.log.

Desktop component command, from apps/desktop:
node ../../node_modules/vitest/vitest.mjs run --project ui src/app/settings/memory/provider-config-panel.test.tsx src/app/settings/memory/provider-config-modal.test.tsx src/app/settings/terminal-backend-panel.test.tsx --maxWorkers=2
PASS: 15 tests / 3 files; exit 0; 15.36s. React act warnings retained in log.
Log: .cache/roadmap-provider-terminal-ui.log.

API regression selection was refined after inspecting actual test names:
scripts/run_tests.sh tests/hermes_cli/test_web_server.py -k 'terminal or declared or memory_provider' -j 1 --file-retries 0 -p no:cacheprovider
PASS: 7 tests; exit 0; 8.1s. Includes declared/native provider writes, credential
redaction, discovery options and configured SSH picker readiness.
Separate selected user-dir provider/OAuth route file: 3 passed, exit 0.
Logs: .cache/roadmap-provider-terminal-api-expanded.log and
.cache/roadmap-provider-terminal-api.log. The earlier 4 web tests overlap the expanded
7-test run and are NOT added twice to distinct coverage totals.

## New two-profile acceptance tests
Added tests/hermes_cli/test_settings_provider_profile_contract.py, exactly two invariants:
1. Real terminal picker PUT/GET under multiplex: Alpha writes, Beta writes, Alpha->Beta->Alpha
   readback, unrelated config and sibling byte preservation, unknown backend rejection.
2. Real declared memory provider PUT/GET using two actual temporary user-plugin/schema paths:
   profile-specific schemas/configs, partial writes preserving unrelated data, secret saved
   only to owning .env and absent from config/readback, Alpha->Beta->Alpha resolution.
   Fixture provider runtime raises if imported; declared Settings still works as designed.

Both use actual authenticated ASGI routes, named-profile resolution, config/storage writers
and temporary disk files. Path.home and HERMES_HOME are isolated; launch home files stay
unchanged. Multiplex state and ambient home scope restore on teardown.
Only terminal readiness probes are stubbed to avoid contacting real remote backends.
No provider SDK/service, audio, SSH connection, container or real secret is used.

Command: scripts/run_tests.sh tests/hermes_cli/test_settings_provider_profile_contract.py -j 1 --file-retries 0 -p no:cacheprovider
PASS: 2 tests; no failures/skips; exit 0; 8.0s.
Ruff check on new test file through existing PM test interpreter: PASS, exit 0.
Log: .cache/roadmap-profile-settings-contract.log.

## Result and limitations
81 distinct checks passed in this slice: 54 existing backend, 10 existing API/user-dir,
2 new API invariants, 15 components. No production fix was necessary or made.
Two inventory rows now have current consumer, persistence and test evidence.
This is not interactive provider/terminal Desktop E2E, external service acceptance,
all plugin schemas/backends, live credentials, complete Settings audit or release approval.
Keep dynamic extensions and stored values; no removal is approved.
Next: STT autodetect visibility and GPT-Live conversation-control audit per research35.
