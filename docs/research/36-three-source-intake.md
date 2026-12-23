# Main roadmap M1: three-source intake checkpoint

2026-10-29. Canonical requirements: the existing Aro multi-source feature roadmap and execution handoff in Notion. This is implementation evidence, not another roadmap. Settings work is retained separately in reports 33–35; this slice returns to feature intake and capability-gap analysis.

## Baseline and provenance

Remote `AroMain` was checked with `git ls-remote` and refreshed: `6bad47766472956d710a7c2b2a5c44bcbf9c723b`. New isolated branch `codex/m1-source-intake`, worktree `.worktrees/m1-source-intake`. Existing owner UI and other feature worktrees are untouched. Open PRs inspected include #12 (other UI work), #14 (draft intake), and #15 (draft M0 collection fix). No automatic commit, push, PR, merge, branch-policy or CI change.

`scripts/aro_upstream_intake.py` reuses the PR14 prototype by **samjuniors**, introduced in commit `57adf82e61e0a34274842a97eb48fefbdaa1f0ef` and read at PR14 head `a005e1b65fed4bbd2abd7b8af05b0c6e0aef7a8f`. It retains its local-Git CLI. The new registry mode delegates to `aro_source_inventory.py`, which reuses the original classifiers. No third-party runtime source was copied; existing attribution/NOTICE remains intact.

## Registered sources

| Source | Default branch | Pinned inspected revision | License metadata | Review role / decision |
| --- | --- | --- | --- | --- |
| NousResearch/hermes-agent | main | f398ff59b8e7da5e404bc4efc8eff9a8e6f430bf | MIT | Backend and cross-surface candidates / RESEARCH |
| deepseek-ai/deepseek-harness | master | f3803c96974ad4a94195fb97e5c637e9c2a3afe3 | MIT | Plugin/service lifecycle patterns / RESEARCH |
| google-research/harness2 | main | 1cfe254e8d25b15f37048c3730134686abe60335 | Apache-2.0 | Controlled offline evaluation / RESEARCH |

Repository identity, default branch, license metadata and heads were verified against GitHub. “Inspected” here means metadata and selected documentation, not complete source approval. The registry uses JSON to keep the standalone collector dependency-free. Full pinned license text, third-party notices and per-path obligations must be reviewed before any code adoption.

## What runs

The explicit `--refresh` mode makes public HTTPS GET requests for the registered pinned commits; no credentials are read or sent. It rejects redirects, invalid repository identities, unsafe/duplicate source IDs, non-full SHAs and oversized metadata. Each response has a 20-second timeout and 2 MB limit. File inventories are capped at the first response (at most 300 rows); display paths have a separate 1–200 bound. Upstream messages and paths stay data inside escaped JSON report blocks. All sources validate before report/snapshot writes.

Without `--refresh`, replay reads only saved snapshots and performs no network requests. Canonical JSON hashes bind the report to each snapshot. Decisions remain RESEARCH; lexical priority and path classifiers are hints, never approval or evidence of feature value. The collector does not clone, check out, import or execute upstream code, load plugins, call models, install packages, modify Aro settings or publish anything.

The live report is [intake/2026-10-29/report.md](intake/2026-10-29/report.md), with JSON and three compact metadata snapshots alongside it. It reports Hermes' one changed test path, a **partial 300-file DeepSeek release response**, and Harness²'s README-only head commit. This is one pinned commit per source, **not** a complete release/history comparison. DeepSeek's broad release metadata is not a proposal to port hundreds of packages.

## Initial capability overlap, not an adoption list

| Candidate | Pinned source evidence | Existing Aro evidence | Decision / next proof |
| --- | --- | --- | --- |
| Reversible plugin registrations and teardown | [DeepSeek architecture](https://github.com/deepseek-ai/deepseek-harness/blob/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/docs/architecture.md): registrations unwind as plugins unload | `hermes_cli/plugins.py`: tracked registration leases, `on_unload`, supervised `spawn_task` | ALREADY_PRESENT primitives; RESEARCH exact failure/cleanup ordering before adding anything |
| Per-agent tool scoping | Same architecture: scoped registry, guarded tool pipeline and per-agent presets | `tools/delegate_tool_toolsets.py`, `tests/tools/test_delegate_toolset_scope.py` | ALREADY_PRESENT delegated scope checks; test all relevant surface/session boundaries before claiming complete parity |
| Typed subagent lifecycle service | Same architecture: AgentRegistry, cancellation and lifecycle events | `agent/subagent_lifecycle.py`; `PluginContext.subagents` exposes handles/snapshots | ALREADY_PRESENT service surface; RESEARCH reconnect/cancel/teardown gaps, no duplicate manager |
| Durable session projections/replay | Same architecture: append-only session events, immutable requests, cancellation settlement | `hermes_state.py`, `agent/replay_cleanup.py`, `tests/tui_gateway/test_tui_gateway_event_replay.py` | RESEARCH semantics and failure contracts; no database replacement or cache-breaking prompt rebuild |
| Bounded harness experiments | [Harness² README](https://github.com/google-research/harness2/blob/1cfe254e8d25b15f37048c3730134686abe60335/README.md): Propose–Probe–Compose and persistent improvement evidence | Existing `evals/` and tests; no conclusion that Aro lacks every underlying component | RESEARCH isolated optional lab only. REJECT adopting its documented unrestricted network/disabled-sandbox executor defaults |

The [Hermes README at its pin](https://github.com/NousResearch/hermes-agent/blob/f398ff59b8e7da5e404bc4efc8eff9a8e6f430bf/README.md) describes memory, skills, delegation, providers and multiple surfaces already present in Aro. Do not treat marketing descriptions or commit titles as verified gaps. DeepSeek remains a rapidly changing developer preview; its Cordis runtime and UI are not integration targets.

## Reproduce and validation

From the isolated worktree, with the PM-built interpreter used in earlier checkpoints:

```text
python scripts/aro_upstream_intake.py --sources-file scripts/aro_sources.json --snapshots-dir docs/research/intake/2026-10-29/snapshots --refresh --json-out docs/research/intake/2026-10-29/report.json --markdown-out docs/research/intake/2026-10-29/report.md
python scripts/aro_upstream_intake.py --sources-file scripts/aro_sources.json --snapshots-dir docs/research/intake/2026-10-29/snapshots --json-out <scratch>/replay.json --markdown-out <scratch>/replay.md
bash scripts/run_tests.sh tests/scripts/test_aro_source_inventory.py
python -m ruff check scripts/aro_upstream_intake.py scripts/aro_source_inventory.py tests/scripts/test_aro_source_inventory.py
git diff --check
```

Windows x64 / Python 3.14.7. Real public metadata refresh: **PASS, three sources**. Offline replay: **PASS, JSON and Markdown byte-identical**. Required isolated runner: **2 tests PASS**, 4.8s, including full CLI replay, legacy local-Git mode, identity/size limits, redirect rejection, fenced untrusted text and preservation of previous reports on invalid input. Ruff: **PASS**. Local logs: primary checkout `.cache/m1-{live,tests,overlap-tests}.log`. No frontend build/UI regression needed: no app/runtime files changed.

The first existing-capability probe also ran through the mandatory runner:

```text
bash scripts/run_tests.sh tests/hermes_cli/test_plugin_worker_lifecycle.py tests/tools/test_delegate_toolset_scope.py
```

Result: **14 tests PASS / 2 files**, 72.5s. Twelve lifecycle cases exercise the real PM worker, offline fixture wheels, persisted state and fresh imports; two delegated-tool scope cases also pass. This supports existing Aro capability evidence but is not complete DeepSeek unload/event/session parity. No external repository implementation was executed by these tests.

## Remaining gates

G1 is **HOLD**, not complete: full history/delta coverage, metadata pagination, scheduled/default-branch workflow and real dispatch evidence remain open. Owner requested CI deferred, so no workflow was activated. G0 protection/baseline CI and publishing remain HOLD. No removals, source-code ports, runtime experiments, paid calls or live-user data changes.

Next main-roadmap work: finish bounded permission/lifecycle overlap probes against Aro's actual contracts, choose one proven missing seam, and propose its smallest Aro-native change. Existing implementations must win over adding duplicate frameworks. Rollback this local slice by dropping only its new scripts/registry/test/report files; do not reset the owner UI or other feature worktrees.

## Recovery continuation: permission and lifecycle probes, 2026-10-30

Resumed the same isolated `codex/m1-source-intake` worktree at `6bad47766472956d710a7c2b2a5c44bcbf9c723b`. The primary checkout's Orbit checkpoint survived, but this host's Orbit SQLite returned `NO_BUILD`; the previous REVIEW ledger could not be recovered and is not presented as current verified state. No stage was recreated or advanced by assumption. The separate desktop/settings work was preserved.

Added **two integration contracts**, not runtime changes, in `tests/hermes_cli/test_plugin_session_contract.py`. Both import a real temporary plugin into two real homes with multiplex mode enabled and profile/secret scopes bound explicitly:

- A→B→A verifies schema visibility, disabled-toolset subtraction, the agent's Tool Search unwrap, and bridge dispatch. Denied calls never reach the fixture handler; allowed calls return the owning home. Direct internal dispatch is exercised only after eligibility is established: `handle_function_call` documents toolset arguments as bridge scope, while ordinary model calls are validated by `agent/turn_tool_validation.py`. An initial test incorrectly treated the internal dispatcher as the ordinary-call authorization gate; the fixture was corrected to follow production entry points, with no runtime restriction added.
- Unloading A from B's ambient scope cancels A's supervised task and removes A's registration even when an unload callback raises. B's task and tool remain live; returning to A shows no tool, repeated unload is inert, and B subsequently cleans up independently. Event-based startup and bounded settlement avoid timing assumptions.

The old test interpreters referenced `C:\Users\Sumit` and could not start under the current Windows account. Fresh PM builds use `.cache/m2-dev-home` and `.cache/m2-http-test-env` in the primary checkout, with `--group dev --group test --extra homeassistant`; the extra supplies the project's pinned aiohttp for real gateway HTTP tests. A first environment without aiohttp skipped that file; the final run includes all eight gateway cases. No raw pip/uv mutation or dependency declaration change was used. Git's migrated-owner warning was handled with process-local `safe.directory`, not a global Git configuration change. Pytest's old cache was bypassed with `-p no:cacheprovider`.

Final command, from this worktree with `HERMES_PYTHON` set to the fresh interpreter:

```text
bash scripts/run_tests.sh tests/hermes_cli/test_plugin_session_contract.py tests/hermes_cli/test_plugin_ownership_ledger.py tests/hermes_cli/test_plugins_loader.py tests/tools/test_delegate_composite_toolsets.py tests/tools/test_preview_scope_gate.py tests/tools/test_connector_session_scope.py tests/gateway/test_multiplex_toolsets_profile_isolation.py tests/tui_gateway/test_tui_gateway_event_replay.py tests/tui_gateway/test_gui_surface_toolsets.py tests/agent/test_subagent_lifecycle.py -j 3 --file-retries 0 -p no:cacheprovider
python -m ruff check tests/hermes_cli/test_plugin_session_contract.py
git -c safe.directory=<this-worktree> diff --check
```

**PASS: 84 tests / 10 files, zero failures or skips, 28.5 seconds, exit 0.** Ruff and whitespace checks also exit 0. Local evidence: primary checkout `.cache/m2-gap-probes-verified.log` and `.cache/m2-http-environment.log`.

Decision: **KEEP existing Aro primitives** for the contracts exercised; no duplicate lifecycle manager or permission framework, upstream code, runtime/UI change, commit or publication. This is a bounded local probe, not full DeepSeek parity or completion of G0/G1/G2. The replay suite verifies the existing in-process ring, not durability across a process restart. Next audit: failed-load rollback and cancellation settlement through actual host teardown/thread entry points, then restart/reconnect replay requirements; reproduce a missing contract before proposing an implementation. Source-history/pagination, licensing, protection and deferred CI/dispatch gates remain open.

## Native cancellation fix and restart check, 2026-10-30

Continued the authorized host-entry-point audit and found one **proven missing contract**. `gateway/run_plugin_rewire.py::reload_plugins_verb` performs forced discovery on a control-socket executor thread. Dashboard activation similarly enters `load_and_go_live` through `asyncio.to_thread`. Forced discovery unloads existing registrations, including tasks created on the host event loop. Previously `hermes_cli/plugins.py::PluginContext.spawn_task` registered a direct `task.cancel()` teardown callback. That mutation is not safe from another thread; with asyncio debug checks enabled, the ledger logs a non-thread-safe-operation error, drops its registration, and leaves the old task stranded despite reporting a successful reload.

The new `test_gateway_worker_reload_settles_tasks_on_their_own_loop` drives the **actual gateway reload verb**, real imported plugins and two homes in multiplex mode. Before the fix it fails on the unchanged `6bad4776` runtime: reload reports success, the ledger logs the thread error, and cancellation never settles within five seconds. The failure is event-based and bounded even when the task loses its wakeup. Log: primary checkout `.cache/m2-task-teardown-red.log`, exit 1; the other three contracts pass.

The fix reuses the ownership ledger. `hermes_cli/plugins_ledger.py::_cancel_background_task` preserves immediate cancellation when already on the owning loop, and otherwise uses that loop's `call_soon_threadsafe` to request it. `spawn_task` delegates its existing teardown callback to this helper. A completed task remains a no-op. No new manager, tool, schema, configuration, dependency, prompt mutation, upstream implementation or UI change. Cancellation remains cooperative; synchronous unload requests it rather than waiting for arbitrary plugin cleanup. A task on a closed/stopped loop cannot be promised settlement.

The second new invariant, `test_failed_plugin_reload_rolls_back_only_its_own_registrations`, passes without another fix: a real A plugin registers a tool and subscription, then raises; even its throwing cleanup callback does not prevent rollback, while B remains callable and returning to A finds no registration. **KEEP existing failed-load rollback** for this tested case; this is not a claim about every persistent provider or abandoned-load race.

Validation on native Windows x64 / Python 3.14.7:

```text
bash scripts/run_tests.sh tests/hermes_cli/test_plugin_session_contract.py -j 1 --file-retries 0 -p no:cacheprovider
bash scripts/run_tests.sh tests/hermes_cli/test_plugin_session_contract.py tests/hermes_cli/test_plugin_ownership_ledger.py tests/hermes_cli/test_plugins_loader.py tests/hermes_cli/test_plugin_event_bus.py tests/hermes_cli/test_plugin_doctor_unload.py tests/gateway/test_late_plugin_rewire.py tests/tui_gateway/test_plugins_manage_late_activation.py tests/tui_gateway/test_tui_gateway_event_replay.py -j 3 --file-retries 0 -p no:cacheprovider
node <primary-checkout>/node_modules/vitest/vitest.mjs run src/json-rpc-gateway-replay.test.ts
python <primary-checkout>/.cache/m2-restart-probe.py <this-worktree> <primary-checkout>/.cache/m2-restart-probe.json
python -m ruff check hermes_cli/plugins.py hermes_cli/plugins_ledger.py tests/hermes_cli/test_plugin_session_contract.py
git -c safe.directory=<this-worktree> diff --check
```

The node command runs from this worktree's `apps/shared`; Python uses the previously PM-built `.cache/m2-http-test-env/Scripts/python.exe`. Targeted red→green: **4 PASS, 7.6s, exit 0** after the fix. Expanded Python regression: **76 PASS / 8 files, zero failures or skips, 17.9s, exit 0**, retries disabled. Shared-client replay: **14 PASS, 1.19s, exit 0**, using existing installed Node/Vitest. Ruff and whitespace checks PASS. Logs: `.cache/m2-task-teardown-green.log`, `.cache/m2-task-teardown-regressions.log`, `.cache/m2-replay-client.log`.

Restart semantics were also exercised with **two real Python processes** against disposable A/B homes, A→B→A in each process, credentials excluded and lazy installs disabled. Process one writes two persisted messages and stamps one transient replay event per session. After it exits, process two reads identical message IDs, roles and content from each home's `SessionDB`, but sees a new replay epoch and an empty event ring. Both children exit 0. Probe script/result/log: primary `.cache/m2-restart-probe.{py,json,log}`. The client tests verify watermark reset, rejection of old-epoch responses, truncated-tail handling and release of waiting history reads using a simulated WebSocket transport. Together these establish the tested storage/epoch/client contracts, **not** a full Electron/backend crash-recovery E2E or durable storage for every streaming frame. Decision: **KEEP existing replay plus persisted-history recovery**, rather than replacing the session database or adding another event store.

This bounded runtime fix is ready for local review. No commit, push, PR, merge or deployment was performed; protected-branch/CI, full G1 intake coverage, licensing review and broader G2 parity remain open. Rollback the runtime fix by reversing only the `plugins.py` callback/import delta and the ledger helper; preserve the existing M1 intake and desktop/settings work. Next: review this cancellation diff as one native contract change, then continue the remaining source history/delta/pagination work; do not present deferred release gates as complete.

## Pagination, pinned history and baseline deltas, 2026-10-30

Reviewed the cancellation change independently: only its two production files and the four-contract test file are included in primary checkout `.cache/plugin-task-cancellation.patch`. `git apply --check` passes against a disposable materialization of the two production files at `6bad4776`, with no intake/UI paths in the patch. This is patch applicability and scope evidence, not a commit, separate tested branch, external review or merge. Existing working changes were preserved.

Extended the existing dependency-free collector, retaining PR14 authorship/provenance and its local-Git CLI. The current registry pins are unchanged. `--refresh` now pages a pinned commit's file list, and collects bounded commit summaries. `--previous-sources-file` accepts an explicit version-1 registry with the same source IDs/repositories and full baseline SHAs; it adds chronological comparison commits, status, rename metadata and file coverage. `--history-limit` is 1–200, default 20. Initial history is newest-first; comparisons are oldest-first. An identical baseline produces an explicit zero-change comparison. Divergence/behind statuses remain data for review, not permission to integrate.

The [GitHub commit API](https://docs.github.com/en/rest/commits/commits#get-a-commit) caps one commit's file listing at 3,000; the [comparison API](https://docs.github.com/en/rest/commits/commits#compare-two-commits) exposes at most 300 range-file entries. These caps stay explicit: reaching either boundary is conservatively marked incomplete. A complete pinned-commit listing does not establish complete repository history or complete range-file coverage. The path display limit remains separate from collection coverage.

Each page is bound to the pinned source/revision; duplicate paths/commits, changed identities, nonsequential/foreign links and inconsistent comparison totals fail the refresh. GitHub's real Link headers use numeric repository routes; the collector recognizes their pagination signal but **constructs every next request from the validated owner/repository/pin**, never follows a supplied URL. Redirects remain rejected. One shared refresh budget limits all sources together to 60 requests and 20 MB; individual responses and offline snapshots remain capped at 2 MB, with 20-second request timeouts. All sources and serialized output validate before any snapshot/report is replaced. Reports retain only compact metadata, not returned patch bodies. No credentials, models, external executors, clone, install, runtime setting or workflow is involved.

Version-2 snapshots retain the history window and baseline, and reports include their canonical SHA-256 hashes. Offline replay verifies that its baseline and history-limit arguments match the saved evidence. Old snapshots remain readable with explicit legacy/partial coverage. An existing legacy CLI test now uses a disposable real Git repository instead of depending on the migrated Windows checkout's ownership.

Live public refresh at the original three pins produced [the current report](intake/2026-10-30/report.md): Hermes **1 file**, DeepSeek **375 files** (all pages; previously only 300), Harness² **1 file**. Recent history contains 20, 20 and 3 commits respectively; the first two windows are explicitly truncated. Then generated [a real comparison report](intake/2026-10-30/delta/report.md) using [comparison-baselines.json](intake/2026-10-30/comparison-baselines.json). These are demonstration baselines selected from each pinned head's collected history, **not newly approved or previously reviewed revisions**. Each range contains one commit. DeepSeek's selected range has zero net changed paths despite the head commit's 375-file parent-relative inventory; the collector preserves the API's distinct comparison result rather than equating commit paths with net range changes.

Actual validation:

```text
bash scripts/run_tests.sh tests/scripts/test_aro_source_inventory.py --file-retries 0 -p no:cacheprovider
python -m ruff check scripts/aro_upstream_intake.py scripts/aro_source_inventory.py tests/scripts/test_aro_source_inventory.py
python scripts/aro_upstream_intake.py --sources-file scripts/aro_sources.json --snapshots-dir docs/research/intake/2026-10-30/snapshots --refresh --json-out docs/research/intake/2026-10-30/report.json --markdown-out docs/research/intake/2026-10-30/report.md
python scripts/aro_upstream_intake.py --sources-file scripts/aro_sources.json --previous-sources-file docs/research/intake/2026-10-30/comparison-baselines.json --snapshots-dir docs/research/intake/2026-10-30/delta/snapshots --refresh --json-out docs/research/intake/2026-10-30/delta/report.json --markdown-out docs/research/intake/2026-10-30/delta/report.md
```

Both refreshes exit 0. Replayed both commands without `--refresh`, directing outputs to scratch: **JSON and Markdown byte-identical for both recent-history and delta reports**, exit 0. The required runner reports **4 PASS, zero failures/skips, 5.5 seconds, exit 0**, retries disabled. Two new contracts were first red on the old collector and now exercise multi-page files/range commits, bounded windows, hard-cap labels, renamed paths, equal baselines, numeric Link routes, identity/duplicate/link rejection, shared byte/request budgets, offline CLI replay and preservation of previous reports/snapshots on failure. Ruff and tracked/new-file whitespace checks pass. Logs: primary `.cache/m1-pagination-{red,tests,live}.log`, `.cache/m1-delta-live.log`; scratch replay outputs use `.cache/m1-{pagination,delta}-replay.{json,md}`.

This closes the first-response-only defect and supplies bounded, reproducible history/delta evidence; **G1 remains HOLD** for deferred workflow recurrence/dispatch, and API-limited or bounded windows are not full-history approval. Full pinned license text/per-path obligations and broader parity remain open. No commit, push, merge, deployment or source-code adoption. Next: pinned license/notice review and choose a specific evidence-backed candidate; keep CI/publication deferred and the cancellation patch separate from intake.

## Pinned legal evidence and optional UI polish source, 2026-10-30

Continued the existing review without adopting an external implementation. The evidence pack in [licenses/manifest.json](intake/2026-10-30/licenses/manifest.json) currently contains **42 legal documents**: Hermes 18, DeepSeek 20, Harness² 4. Native PowerShell revalidated every file's byte length, SHA-256 and Git blob SHA-1, then matched each blob against its saved pinned tree response. All checks PASS. The three saved trees are non-truncated (23,073 / 22,639 / 152 entries); this is a tree/filename inventory, not proof that all source headers and dependency closures have been reviewed. Earlier capture output counted 41 before the additional Cua-driver notice was included; the current manifest and verification count are authoritative.

Root observations: [Hermes LICENSE](https://github.com/NousResearch/hermes-agent/blob/f398ff59b8e7da5e404bc4efc8eff9a8e6f430bf/LICENSE) is MIT with Nous Research's 2025 notice; [DeepSeek LICENSE](https://github.com/deepseek-ai/deepseek-harness/blob/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/LICENSE) is MIT with DeepSeek's 2026 notice; [Harness² LICENSE](https://github.com/google-research/harness2/blob/1cfe254e8d25b15f37048c3730134686abe60335/LICENSE) is Apache-2.0. These agree with registry metadata. Aro's existing LICENSE text matches pinned Hermes after newline normalization; its raw hash differs. The existing Aro LICENSE and NOTICE were preserved.

Scoped observations and engineering dispositions:

- Hermes has a separate Apache-2.0 license and attribution NOTICE under `plugins/security-guidance/`; optional skills/plugins carry their own notices. The root MIT label alone is not evidence about those subpaths. Existing plugin lifecycle code remains the reuse choice; do not import unrelated plugins or optional skills.
- DeepSeek's [THIRD_PARTY_NOTICES.md](https://github.com/deepseek-ai/deepseek-harness/blob/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/THIRD_PARTY_NOTICES.md) distinguishes vendored MIT libraries, native BSD-3-Clause packages, separately declared SDK/platform payload terms, MPL components and development-only tooling. Its vendored Cordis and HMR notices credit Shigma; `LICENSE.cua-driver` credits Cua AI. These named texts were retained, not collapsed into the root DeepSeek notice. Do not transplant the monorepo runtime, UI, binary bundles or dependency closure.
- Harness²'s `third_party/lab_runner/LICENSE` is MIT with Harvey AI attribution; `third_party/jb_runner/LICENSE` is Apache-2.0. [WorkBuddy's nested license](https://github.com/google-research/harness2/blob/1cfe254e8d25b15f37048c3730134686abe60335/third_party/wb_runner/LICENSE) contains a separate additional territorial-limitation section referring to the EU. **Exclude that runner from the current adoption scope.** Do not label every third-party runner Apache-2.0 or treat the root license as a clearance for the bundled benchmark stack.

This is factual notice/provenance review, not a legal interpretation or whole-repository adoption approval. Candidate-specific source headers, manifests, dependencies, modifications and distribution notices still need review for any actual port. The evidence texts are research records; no third-party implementation, executable, dataset or visual asset was integrated and no product license/notice was replaced.

The owner also requested [OpenAI Apps SDK UI](https://github.com/openai/apps-sdk-ui) as a possible way to polish Aro UI/UX. Added it to the existing [Notion research index](https://app.notion.com/p/4074f681d488813b8167c510856ef1a3) and appended the decision/progress to the [existing roadmap](https://app.notion.com/p/4074f681d48881c9a3bbe02c58ca5501), preserving the DeepSeek reference and prior roadmap content.

The official [README](https://github.com/openai/apps-sdk-ui/blob/main/README.md) describes a React/Tailwind component library for ChatGPT Apps, and the inspected [main manifest](https://github.com/openai/apps-sdk-ui/blob/main/package.json) declares 0.2.2/MIT with React 18/19 and Tailwind 4 peers. These main-branch references are **not immutable adoption pins**. The inspected Aro desktop baseline uses React 19.2.7, Tailwind 4.3.3 and Radix UI 1.6.7, alongside existing Aro primitives/tokens. Major peer compatibility is plausible; no component build/runtime compatibility is claimed.

Decision: **RESEARCH / conditional ADAPT** for a selected control only when it demonstrates an improvement over Aro's own component. Preserve the current design system, token values, state/action adapters and backend contracts. Review CSS/global reset scope, theme behavior, accessibility/focus/keyboard/reduced-motion states, router/provider integration, dependency and bundle impact; pin a reviewed version and run relevant component/visual tests before adopting it. No SDK installed, stylesheet imported, frontend migrated, lockfile changed or model/API credential provisioned. DeepSeek remains an architecture research source, not a substitute UI SDK.

No new application tests were necessary for this documentation-only continuation; the earlier 4 intake / 76 Python lifecycle / 14 replay checks are historical evidence, not reruns. Current validation is the 42-document integrity/tree-binding check and targeted document preservation. CI/protection, scheduled workflow dispatch and publication remain deferred/open. Next bounded runtime audit: abandoned plugin-load cleanup and late registration/task attempts, using existing Aro lifecycle machinery; UI SDK adoption stays conditional on a specific component gap.

## Abandoned load: supervised task admission, 2026-10-30

Followed the saved checkpoint with two real-import invariants in `tests/hermes_cli/test_plugin_load_abandonment.py`. Each fixture creates real plugin/config files in two disposable homes, enables multiplex semantics with explicit home/secret scopes, and drives actual discovery and the configured two-second import/register deadline. Events coordinate late attempts and every abandoned worker is released/joined during cleanup.

Before this change, late `register_tool`, hook, subscription and unload-callback attempts were correctly ignored after the timed-out load had been cleaned up. **KEEP those existing guards** for this exercised case. However `PluginContext.spawn_task` still admitted work: its coroutine body ran after timeout. It also admitted work when timeout occurred between task creation and registration of its ownership handle. Both timings are reproduced in one task invariant; the registration invariant is independent. The pre-fix required-runner result is **1 failed, 1 passed**, with explicit evidence for both task timings in primary checkout `.cache/m2-abandoned-load-red.log`.

The fix keeps the facade thin. `PluginContext.spawn_task` delegates to `hermes_cli/plugins_ledger.py::_spawn_background_task`, alongside the existing ownership and owning-loop cancellation helpers. Admission checks the context's existing abandonment flag. A refused, unowned coroutine is closed and raises a named timeout error. Once a task owns the coroutine, a second abandonment check disposes its registration (requesting cancellation) instead of incorrectly closing its coroutine. That closes the ownership-attachment race without adding a manager, deadline, flag, dependency or model tool. Normal input validation, task naming, returned asyncio.Task, done-callback disposal and the earlier owning-loop cancellation contract are preserved.

The tests verify that rejected work does not execute its body or return an active task, its coroutine closes, no tool/hook/subscription/ledger entry reappears in A, and B stays callable through B→A→B scope checks. The attachment timing pauses only the host ownership-recording seam; the real task, loader thread, configured deadline, registries, cleanup and module imports execute normally. This is a cooperative ctx API contract: Python does not kill abandoned plugin threads, and plugins retain the in-process trust posture described by SECURITY.md. No assertion is made about every arbitrary registrar interleaving.

Actual native Windows x64 / Python 3.14.7 validation using the existing PM-built interpreter:

```text
bash scripts/run_tests.sh tests/hermes_cli/test_plugin_load_abandonment.py -j 1 --file-retries 0 -p no:cacheprovider
bash scripts/run_tests.sh tests/hermes_cli/test_plugin_load_abandonment.py tests/hermes_cli/test_plugin_session_contract.py tests/hermes_cli/test_plugin_ownership_ledger.py tests/hermes_cli/test_plugins_loader.py tests/hermes_cli/test_plugins.py tests/hermes_cli/test_plugin_event_bus.py tests/hermes_cli/test_plugin_doctor_unload.py tests/gateway/test_late_plugin_rewire.py tests/tui_gateway/test_plugins_manage_late_activation.py tests/tui_gateway/test_tui_gateway_event_replay.py -j 3 --file-retries 0 -p no:cacheprovider
python -m ruff check hermes_cli/plugins.py hermes_cli/plugins_ledger.py tests/hermes_cli/test_plugin_load_abandonment.py
git diff --check
git diff --no-index --check -- /dev/null tests/hermes_cli/test_plugin_load_abandonment.py
```

Targeted post-fix: **2 passed, 11.4 seconds, exit 0**. Expanded: **164 passed, 1 failed across 10 files, 43.2 seconds, exit 1**, retries disabled; the nine focused lifecycle/activation/replay files pass all 78 cases. Ruff and tracked/new-test whitespace checks PASS. Logs are primary `.cache/m2-abandoned-load-{green,regressions}.log`.

The wider suite's one failure is `TestPluginDiscovery::test_enabled_portable_plugin_registers_components` in `test_plugins.py`: it puts a native Windows temporary path in `app.darwin.location`, which the existing portable-manifest validator rejects. Verified the separate `pr-c-voice` worktree is at the same `6bad47766472956d710a7c2b2a5c44bcbf9c723b` baseline with no Python plugin/test changes and an identical test-file hash; confirmed imports resolve to that baseline's Python source, then ran:

```text
bash scripts/run_tests.sh tests/hermes_cli/test_plugins.py -k test_enabled_portable_plugin_registers_components -j 1 --file-retries 0 -p no:cacheprovider
```

That baseline independently fails at the same assertion/validation message (**1 failed, 86 deselected**). Log: `.cache/m2-abandoned-baseline-portable.log`. Baseline source and existing UI work were not edited. The unrelated fixture was left unchanged; the broad run is not described as wholly green or as a new regression fixed by this patch.

Updated the existing Notion roadmap with the bounded result and baseline failure. Work remains local/uncommitted, with intake and desktop/settings changes preserved. The original cancellation-only patch remains a separate historical review artifact; it has not been silently replaced by this additional fix. Next: review this deadline-admission change, then address the confirmed native-Windows portable-fixture failure as a separate small follow-up. CI, protection, dispatch, dependency/header review and publication gates remain open.


### 2026-10-30 — Native fixture and combined regression gate

Corrected only the portable test fixture to use canonical `hermes_platform.host.facts.os_family()` and assert the registered executable path for the actual host. Production validation remains unchanged. Focused native Windows regression: 1 passed, exit 0, 5.2s (`.cache/m3-portable-fixture-green.log`). Combined required runner: 169 passed across 11 files, 0 failed, retries disabled, exit 0, 39.8s (`.cache/m3-combined-gate.log`). Tracked whitespace check passed.

Prepared `.cache/m3-review-series/`: 01 native fixture, 02 preserved owning-loop cancellation patch, 03 abandoned-load task admission. Sequential `git apply --check` and apply against baseline `6bad47766472956d710a7c2b2a5c44bcbf9c723b` succeeded in a disposable minimal tree; all five resulting source/test files matched the tested worktree text. `validation.json` records patch hashes and comparisons. This is local review preparation, not independent branch test execution or external review. No commits, pushes, PRs, merges or deployments.


### Local gate audit after review packaging

Ordered patch application and final-source comparison PASS. Targeted Ruff on all eight changed Python files PASS. Roadmap gates remain distinct: G0 protection/CI deferred; G1 recurrence/dispatch deferred; G2 broader surface parity not established; G3 independent review/PR pending; G4 optional Harness Lab not implemented or measured; G5 release acceptance pending. No whole-program completion or release readiness is claimed. Patches remain local and reverse in order 03, 02, 01 on a clean matching baseline; do not apply reverse patches over unrelated user edits. SDK UI remains conditional and candidate license/header/dependency review remains open.


## Profile RPC and surface parity gate, 2026-10-30

Ran the existing remote-GUI surface resolver, toolset pin/readback, plugin RPC settings/removal/profile routing, Web credential/profile mutation, prompt-cache identity and shutdown cleanup contracts through the mandatory runner: **92 passed across 11 files, no failures/skips, exit 0, 51.0s**, retries disabled. Log: primary `.cache/m4-surface-parity.log`. Tests exercise real scope/config/storage paths where available; dashboard installation actions and process-spawn seams remain stubbed, and no renderer was launched.

Added two integration invariants in `tests/tui_gateway/test_plugin_rpc_profile_contract.py`: actual RPC dispatch, actual named-profile resolver, real on-disk plugin manifests/config/metadata and real settings/removal primitives in two disposable homes with multiplex active. Alpha writes read back through Alpha→Beta→Alpha, Beta config bytes remain unchanged, secret/type/unknown-key refusals preserve both configs, and removal cleans only Alpha's install/metadata. A subsequent Alpha settings call cannot resurrect the removed plugin; Beta remains readable. Every RPC restores the ambient home override. **2 passed, exit 0, 26.4s**, retries disabled; `.cache/m4-rpc-profile-contract.log`. Ruff PASS. No runtime fix was needed: KEEP existing scoped RPC/settings/removal mechanisms. This supports backend contracts shared by clients, not complete visual or transport E2E parity.


## Session-boundary gate and candidate dispositions, 2026-10-30

Mandatory runner `bash scripts/run_tests.sh tests/agent/test_subagent_lifecycle.py tests/tui_gateway/test_subagent_snapshot.py tests/tui_gateway/test_subagent_child_mirror.py tests/tui_gateway/test_approval_cancelled_on_reap.py tests/gateway/test_subagent_protection.py tests/gateway/test_tui_approval_redaction.py -j 3 --file-retries 0 -p no:cacheprovider`: **40 passed across 6 files, zero failures/skips, exit 0, 26.0s**. Log: primary `.cache/m4-session-boundary.log`. Snapshot tests use real ownership registries and transcript I/O; other cases use fake children, transport captures and import mocks. These prove the exercised cooperative lifecycle/ownership, tail limits, steering rejection, mirror routing and deny-resolution contracts, not real provider execution or full GUI E2E. Together with the preceding two runs this continuation passed **134 tests across 18 files**.

Final bounded dispositions for the original five candidates (source pins/links remain in the initial overlap section):

1. Reversible registrations: **ADAPT the proven native gaps only** through existing ledger cancellation and abandoned-load admission patches; **KEEP** existing registration rollback and scoped RPC settings/removal. Prune plan: no Cordis/runtime/framework import, no new manager/dependency/config/tool; runtime review patches02/03 remain separate.
2. Per-agent/tool scope: **KEEP** existing delegated restrictions, profile-bound pin/readback and session-source GUI eligibility for the tested cases. **SKIP** a duplicate permission framework. Profile RPC two-home evidence is now explicit; renderer-driven denial acceptance remains pending.
3. Typed subagent lifecycle: **KEEP** current service and owned-child projection/tail/steering for the tested contracts. **SKIP** another registry/event system. No claim about all provider failures or every concurrent lifecycle race.
4. Session replay: **KEEP** current replay epoch plus persisted-history recovery, previously verified by two-process probe and shared-client tests. **SKIP** event-store/database replacement absent a reproduced requirement gap. Current approval reaping/mirror tests add bounded backend evidence; interactive reconnect/crash acceptance remains open.
5. Harness experiments: **SKIP for this runtime change set**; optional isolated evaluation lab remains RESEARCH. No production optimizer, executor dependency, baseline-gain claim, benchmark spend or external runner adoption. A later lab needs a concrete task set, bounded executor and measured held-out result before G4 can pass.

A separate test-only follow-up is `.cache/m3-review-series/04-profile-rpc-contracts.patch`, with disposable-tree apply/source-match proof and SHA256 in `profile-contract-validation.json`. Original patches01-03 and their validation remain unchanged. New test Ruff PASS; tracked/new-file whitespace checks produced no whitespace diagnostics (Git's ordinary LF/CRLF notice is unrelated). No commits/push/PR/merge/deploy. Existing user desktop/settings work is untouched. All-program G0-G5 and interactive UI acceptance remain open as stated in the Orbit checkpoint.


## Client reconnect and approval input gate, 2026-10-30

Used installed Vitest against isolated worktree source: shared `json-rpc-gateway-replay`, `json-rpc-channel`, `reconnect-backoff` **32 passed/3 files, exit0,1.57s** (`.cache/m5-shared-client.log`); TUI `approvalAction` **11 passed/1 file,exit0,5.88s** (`.cache/m5-tui-approval.log`). Web's normal Vitest entry point first failed bundled plugin resolution, and its runner loader failed `__dirname`; these are config startup errors, not passing full-suite evidence. The two pure Web reconnect modules were then run with an explicit isolated Node config: **22 passed/2 files,exit0,0.77s** (`.cache/m5-web-reconnect-isolated.log`). Total **65 tests**, not live UI acceptance.

The worktree Desktop compiled successfully from its own source using already installed compiler packages and existing prepared icons/stamp/native inputs; Vite84s, compiler exit0 (`.cache/m5-desktop-build-prepared.log`). The prepared stamp originated in the primary checkout, so this is a local acceptance build, not release provenance. Root/Desktop/Web dependency junctions reuse existing local installs; no package download, npm install or lockfile change. Initial missing-worktree-dependency build failure is preserved in `.cache/m5-desktop-build.log`.

Native Windows preparation identified core fixture gaps: HOME alone leaves Python's USERPROFILE outside the sandbox, bare temporary Windows paths are not shell-safe, and the fake logged-out gh needs a .cmd entry. Local test-only changes bind USERPROFILE, create native AppData dirs and point APPDATA/LOCALAPPDATA there, add the .cmd shim, and normalize/quote the two controlled victim paths. An initial path-expression escaping mistake caused a TypeScript syntax failure and was corrected before an app launched. First real Electron attempt then failed during bootstrap at `electron/link-metadata.ts` (`Failed to get userData path`); explicit AppData fixture correction is under test. No interactive approval PASS is claimed yet. No arbitrary source fixture failure is described as a product vulnerability or fixed runtime defect.


## Native Electron interactive approval acceptance, 2026-10-30

After the AppData fixture correction, ran `node .../@playwright/test/cli.js test --config e2e/core/playwright.config.ts interactive-prompts.spec.ts --workers 1 --retries 0` against the isolated worktree build, installed Electron40 runtime and PM-built Python. **1 passed, exit0,1.4m**; `.cache/m5-desktop-approval-appdata.log`. Real Electron renderer, real backend, real terminal tool and real persisted transcript are exercised; only inference is replaced with the loopback scripted provider and fixture credential. Clarify's chosen value reaches the provider, the controlled temporary victim exists before approval and is removed only after run-once, deny preserves its separate victim, both turns settle, and transcript invariants pass. No real credentials/provider calls or source/runtime setting changes were used.

Added one native-Windows-only behavioral test `apps/desktop/e2e/core/sandbox-windows.unit.test.ts`. It launches an actual Node child with coreAppEnv and checks native homedir equals the sandbox, existing AppData directories remain inside it, the explicit gh.cmd returns logged-out, and the parent's USERPROFILE/APPDATA remain unchanged. **1 passed,exit0,0.988s** via desktop Vitest electron project (`.cache/m5-sandbox-windows-unit.log`). This extends the existing harness rather than introducing another one. The full transcript/reconnect scenario is running separately; no result is inferred from the passing approval case.


## Owner correction: canonical Codex UI checkout, 2026-10-30

Owner flagged that current work must use yesterday's Codex main UI/design system. Verified primary `E:/Projects/SamjuniorsProducts/Aro` is branch `codex/chatgpt-live-parity` at6bad4776 plus extensive preserved staged/unstaged/untracked Codex work. Canonical primary doc33 explicitly records: **Codex is Aro's main UI; other themes supply colors**. Its main.tsx sets `data-aro-shell=codex`; new CodexNavigation/codex-shell.css and related surface/task CSS are absent from this intake worktree. Shared HEAD does not mean identical UI when important work is uncommitted.

The isolated intake final transcript/reconnect scenario did pass after the test-oracle/readiness corrections (**1 passed,exit0,1.2m**, `.cache/m5-desktop-reconnect-aro.log`), and the earlier approval scenario passed. **Neither certifies the current primary Codex UI**. The browser tests and screenshots used the older intake frontend snapshot. Work on that frontend is stopped; no primary UI source was overwritten or changed. Keep runtime/intake/test patches separate. Resume UI work only against the primary Codex authority, reading its existing DESIGN.md/doc33/current source before building/testing. Do not reset/checkout over user work or copy the older frontend into it. Full current-source acceptance, remote CI and release gates remain open.
