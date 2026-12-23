# M0 baseline checkpoint — 2026-10-29

Status: **G0 HOLD**. This is an execution checkpoint, not a replacement roadmap.
Canonical requirements: [implementation handoff](https://app.notion.com/p/4074f681d48881bab061e6442892d923) and [Settings audit](https://app.notion.com/p/4074f681d48881bd9c2be570161b8406).

## Reproducible source and rollback

- GitHub API and fresh `git fetch origin AroMain` agree on baseline `6bad47766472956d710a7c2b2a5c44bcbf9c723b`.
- Isolated branch: `codex/m0-baseline`. Initial worktree was clean; merge-base with AroMain equals baseline.
- Primary checkout `codex/chatgpt-live-parity` contains pre-existing staged/unstaged Desktop changes. None were copied or modified.
- Recreate with `git worktree add -b codex/m0-repro <new-directory> 6bad47766472956d710a7c2b2a5c44bcbf9c723b`.
- Rollback: baseline SHA above; repair can be reverted with `git revert 9ebc1dc426`. No user data, config, schema, or assets changed.
- Default branch remains `main`; do not treat its PRs or scheduled workflow behavior as AroMain's.

## Protection and open PRs

Live branch API: `protected=false`, protection disabled, required contexts empty.
Protection GET returns 403 "Resource not accessible by integration".
Rulesets GET returns 403 "Upgrade to GitHub Pro or make this repository public to enable this feature."
Do not infer protection from documentation. Owner has agreed to have an administrator enable it; plan/billing/visibility were not changed.

Administrator acceptance: PR-only; required review; dismiss stale approvals; no force-push/deletion; no bypass; required aggregate **All required checks pass** from `.github/workflows/ci.yaml`. Verify effective enforcement via API after configuration, including administrator policy. Review how the owner obtains an independent review before enabling review requirements.

Open PR snapshot: [#12](https://github.com/samjuniors/Aro/pull/12) AroMain → main (not this program's merge target);
[#13](https://github.com/samjuniors/Aro/pull/13) dependency updates → main;
[#14](https://github.com/samjuniors/Aro/pull/14) draft curated intake → AroMain, head `a005e1b65fed4bbd2abd7b8af05b0c6e0aef7a8f`.
No merges or external code imports performed.

## CI triage

[CI run 40063422528](https://github.com/samjuniors/Aro/actions/runs/40063422528), head baseline SHA, failed.
Important: job logs say `refs/pull/12/merge` at `3648a192252ba8026a212b299c9925d320084693`; this is PR-to-main evidence, not a clean AroMain-only test run. Local reproductions below distinguish shared failures.
Docker run 40063422414 succeeded; Nix/install runs were cancelled. Cancelled/skipped jobs are **NOT RUN**, never PASS.

| Failure / job ID | Verified cause | Bounded remediation / owner lane |
| --- | --- | --- |
| Ruff 120781740986 | Stray triple quote at tests/pm/test_held_entry_windows_live.py:8 prevents collection | Reuse PR14 commit 6c8ee33b41b6eb711de299b7c4533ca2339659c3 via cherry-pick, preserving author; now 9ebc1dc426 |
| Windows footguns 120781741017 | Literal scratch path occurs inside committed apps/desktop/.eslint-ci-fixes.json diagnostic/source payload | Resolved in the 2026-11-02 continuation by removing the generated report and ignoring future local copies. No production or CI consumer referenced the file |
| Attribution 120781740722 | Unmapped noreply@example.com (Aro design patches) | Resolved in the 2026-11-02 continuation with the owner-provided `samjuniors` mapping; the five matching commits retain their original authorship |
| Icons 120781740740 | Regeneration changes 90 assets, including master SVGs | Brand/build follow-up: generator uses Nous girl sources; define Aro source-of-truth before regenerating. Do not overwrite Aro branding to make CI green |

## Actual validation on Windows x64

- Baseline Python 3.14.7 `compile(Path(...).read_text(encoding="utf-8"), path, "exec")`: **FAIL**, unterminated triple-quoted string, line 8.
- Same compile after cherry-pick: **PASS**. This verifies syntax only, not Windows DLL/reinstall behavior.
- `python scripts/check_no_tmp_literals.py apps/desktop/.eslint-ci-fixes.json`: **FAIL**, one literal path; reproduced on clean baseline. The report is a large generated ESLint result including machine paths and source snippets.
- Existing Desktop Vitest: `node <existing-node-modules>/vitest/vitest.mjs run --project ui src/app/settings/subpages.test.ts src/app/settings/appearance-settings.extra-slot.test.tsx src/app/settings/appearance-contrib.test.tsx`: **BLOCKED before collection**, Vite realpath EPERM and Tailwind native module loading.
- Retry with `--configLoader runner`: **BLOCKED before collection**, picomatch CommonJS `require is not defined`. Zero tests executed.
- Checkout runtime Python lacks pytest. Provisioned successfully using `python -m pm.build_env --source . --out .m0-test-env --group dev --group test --python C:/Users/Sumit/AppData/Local/hermes/tools/python-3.14.7+20260901-win32-x64/python.exe`, with project-local HERMES_HOME and HERMES_RUNTIME_DIR. Initial restricted-network attempt failed DNS; authorized network retry succeeded. No raw pip/uv mutation.
- `HERMES_PYTHON=<worktree>/.m0-test-env/Scripts/python.exe HERMES_TEST_WORKERS=2 bash scripts/run_tests.sh tests/pm/test_held_entry_windows_live.py`: **PASS**, 1 file, 2 tests, 0 failures, 8.7 seconds. Windows-native DLL mapping and read-only cleanup both executed. Git Bash needed authorized sandbox escalation for its Windows named object; the runner used its hermetic environment and temporary home.
- `.m0-test-env/Scripts/python.exe -m ruff check tests/pm/test_held_entry_windows_live.py`: **PASS**.
- `.m0-test-env/Scripts/python.exe -m ruff check . --extend-exclude .m0-state,.m0-test-env`: **PASS** across source; only the disposable local runtime/test environments excluded. No source rule disabled.
- Full frontend/backend/security/integration, app build, screenshots, keyboard, narrow viewport, model/provider/approval/voice/memory/session/CLI/TUI/Web smoke: **NOT RUN**. No green baseline claimed.

## 2026-11-02 focused cleanup continuation

- Reconfirmed `apps/desktop/.eslint-ci-fixes.json` was introduced as a generated, machine-specific ESLint report and has no code, workflow, package-script, or documentation consumer beyond this checkpoint. Removed it from source control and added the exact path to `.gitignore`; the Windows scratch-path scanner remains unchanged.
- Reconfirmed five commits authored as `Aro design patches <noreply@example.com>`. Added the owner-provided `contributors/emails/noreply@example.com` mapping to `samjuniors`; no commit metadata or history was rewritten.
- Work was recreated from published PR #15 head `b68e592d19b6b40f9635595d5a4fc432377d31b1` in a fresh worktree owned by the current Windows account. The stale prior test environment referenced a removed user profile and was not reused.
- Required `scripts/run_tests.sh` run with retries disabled: **11 passed across 2 files**, covering the contributor map and live Windows held-entry cleanup (16.8 seconds, 2 workers).
- `scripts/audit_pr_attribution.py`: **PASS**, all branch contributor emails mapped. `git diff --check`: **PASS**. `git ls-files --error-unmatch apps/desktop/.eslint-ci-fixes.json`: expected non-zero result, confirming the report is absent from the updated index; `git check-ignore` confirms the exact path is ignored.
- PR #15 remains draft and G0 remains HOLD until remote CI executes and the protection/icon gates are resolved.

## Settings audit checkpoint

[31-settings-inventory.csv](31-settings-inventory.csv) is a **partial evidence inventory**, not removal approval. Rows with incomplete consumers/tests must remain HOLD. All controls not represented still need individual trace.

Config-driven ownership: `constants.ts` / `config-subpages.ts` → `ConfigSettings` → `src/api/config.ts` → profile-bound REST `PUT /api/config` → `hermes_cli/web_routers/config_env.py` → strict load/deep merge/save under owning profile. Web shares REST; CLI shares config loader; TUI retrieves full config via `config.get`. Provider schema is dynamic. Existing keys can remain visible through inferred schema even after schema-field removal.

Voice already filters provider-specific fields using `voiceFieldVisible`, including search. Further simplification needs runtime evidence. Separate research findings: absent STT provider means backend autodetect, while UI assumes local; delegation child default is 10 in runtime/defaults but tools/AGENTS.md says 3. Neither is a reproduced runtime bug.

Appearance source chain: `subpages.ts:134` defaults Appearance to general → `index.tsx:104,520` passes resolved page → `appearance-settings.tsx:1149` mounts extra slot only for undefined → registered `aro-appearance-settings` is excluded. Existing slot test renders undefined directly and misses resolver integration. **Runtime reproduction HOLD**. Proposed subsequent slice: mount on general using existing show predicate, behavior test with real resolver plus route E2E. No preference migration/deletion needed.

Export uses `hermes-config.json`; import accepts JSON MIME/extension without basename validation. A filename-only Aro export change should preserve legacy import, but actual import regression must be tested. Shared Import action may also lack its input outside ConfigSettings; keep as a separate reproduction candidate.

## Next gate

Fresh [PR15 CI run 40816854593](https://github.com/samjuniors/Aro/actions/runs/40816854593) at head `9da30794e3c663e9364f7ef6a39010e1b2cd07d2` failed **before jobs started**. Check-run 123259837362 annotation: "The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings". Docker/Nix runs also had no executed steps. This is an account-level execution blocker, not evidence that the syntax repair failed or that old failures cleared. Account owner must restore Actions eligibility and rerun. No billing settings changed.

1. Administrator enables and verifies effective AroMain protection.
2. Account owner restores GitHub Actions eligibility, then obtain fresh AroMain-targeted remote CI evidence for this focused repair; local live Windows and Ruff checks passed.
3. Complete Aro icon generator/output provenance and freshness remediation in a separate focused reviewed change.
4. Repair frontend runner, then reproduce Appearance in built UI and capture smoke matrix with disposable profiles.
5. Complete per-control inventory and approvals before any removal. Keep PR-A routing/naming and M1+ implementation gated.

## 2026-11-02 current consolidated-head readiness
Read-only GitHub API: AroMain is now default, private, at 0c9d610b9c; protected=false. Protection/rules endpoints return 403. CI setup annotation at run 41418024299 confirms failed account payments or insufficient Actions spending limit prevented startup. Owner deferred account remediation and requested continued local work. G0 remains HOLD. Detailed evidence: ../../.agent/aro-program/evidence/local-continuation-2026-11-02.md. No account/repository settings changed.
