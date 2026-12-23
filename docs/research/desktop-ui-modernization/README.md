# Aro desktop visual modernization evidence

Baseline: owner branch feat/aro-vercel-ui-sdk at 4a5caf42b059fa54f71d5800ff764b913e1c1565 plus all 38 inherited pending files, hash-verified and checkpointed as e8a48816e6. Owner checkout and protected worktrees are unchanged.

The pre-removal audit has 86 surface rows: 68 route/settings surfaces captured in light and dark plus 18 contextual/native capability families. Contextual rows explicitly distinguish source trace from executed scenario evidence. No row is a claim that every runtime state was exercised.

- audit-matrix.csv/json: source, current/replacement, defects, accessibility limits, status and proposed action.
- source-inventory.csv/json: every non-test TS/TSX/CSS source; static reachability is not deletion proof.
- branding-candidates.csv: AST string/JSX candidates; internal names, provider/model identities, commands, paths and attribution must be reviewed, not mass-renamed.
- Local full screenshots and capture manifest: aro-ui-mission-evidence/before beside the isolated checkout.

## Verified baseline

Production build and four TypeScript checks passed. Four inherited UI test files passed (36 tests). Restricted-runner temporary-file rename and GUI startup were environmental failures; native runs use temporary app/backend state, stripped credentials and a local mock inference server.

## Required boundaries

Keep backend/RPC/IPC semantics, storage keys, runtime and agent engine, assistant-ui, PTY lifecycle and real provider identities. Keep NOTICE, licenses and third-party attribution. Do not change or integrate protected PRs #42/#43 or the independent runtime worktree. No merge/release before acceptance.
