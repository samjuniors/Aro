# Evidence: Rebrand Execution & Billing Decoupling Audit (2026-11-04)

**Date:** 2026-11-04  
**Author:** Antigravity  
**Commit Baseline:** `samjuniors/Aro:AroMain`  
**Status:** ALL TESTS PASS (Exit code 0)  

---

## 1. Summary of Implementations

### A. Protected Registries & Upstream Git Upgrade Protocol
* Canonical registry created at [.agent/aro-program/REBRAND-MIGRATION-REGISTRY.md](file:///e:/Projects/SamjuniorsProducts/Aro/.agent/aro-program/REBRAND-MIGRATION-REGISTRY.md).
* Research ledger created at [docs/research/43-deep-rebrand-and-billing-ledger.md](file:///e:/Projects/SamjuniorsProducts/Aro/docs/research/43-deep-rebrand-and-billing-ledger.md).
* Registered both in [.agent/aro-program/DOCS-REGISTRY.md](file:///e:/Projects/SamjuniorsProducts/Aro/.agent/aro-program/DOCS-REGISTRY.md).
* Enforced rule: **No future agent or upstream git merge may delete or overwrite these files**.

### B. Billing Decoupling & Precedence
* Updated `resolve_portal_base_url` in `hermes_cli/nous_billing.py` to support `ARO_PORTAL_BASE_URL` and `ARO_BILLING_PORTAL_URL` with precedence over legacy `HERMES_PORTAL_BASE_URL`.
* Unit test `test_aro_portal_base_url_precedence` in `tests/hermes_cli/test_billing_portal_url.py` passes (3/3 tests).

### C. Core Constants & Home Directory Dual Resolution
* Updated `hermes_constants.py` to resolve `ARO_HOME` and `ARO_DATA_DIR_SUFFIX` before `HERMES_HOME`.
* Exported canonical aliases: `get_aro_home`, `get_process_aro_home`, `display_aro_home`, `aro_home_key`, etc.
* Created `aro_constants.py` forwarding all constants.
* Unit test suite `tests/test_aro_constants.py` passes (3/3 tests).
* Legacy suite `tests/test_hermes_constants.py` passes with zero regressions (45/45 tests).

### D. Core Logging & State Facades
* Created `aro_logging.py` as Aro-native centralized logging module.
* Created `aro_state.py` forwarding state persistence (`AroStateDB = SessionDB`).

### E. Desktop Client & Electron Path Resolvers
* Created `apps/desktop/src/aro.ts` exporting `aroApi` and `AroGateway`. Verified in `src/aro.test.ts` (1/1 pass).
* Created `apps/desktop/electron/windows-aro-path.ts` exporting `resolveVenvAroCommand`. Verified in `electron/windows-aro-path.test.ts` (1/1 pass).

---

## 2. Test Verification Log

```bash
# Python billing URL tests
.cache\m2-test-env\Scripts\python.exe -m pytest -p no:cacheprovider tests/hermes_cli/test_billing_portal_url.py
# Result: 3 passed in 5.99s

# Python aro_constants tests
.cache\m2-test-env\Scripts\python.exe -m pytest -p no:cacheprovider tests/test_aro_constants.py
# Result: 3 passed in 1.83s

# Python hermes_constants regression check
.cache\m2-test-env\Scripts\python.exe -m pytest -p no:cacheprovider tests/test_hermes_constants.py
# Result: 45 passed, 6 skipped in 6.09s

# Combined Python rebrand regression test
.cache\m2-test-env\Scripts\python.exe -m pytest -p no:cacheprovider tests/hermes_cli/test_billing_portal_url.py tests/test_aro_constants.py tests/test_hermes_constants.py
# Result: 51 passed, 6 skipped in 7.68s

# Desktop rebrand Vitest suite
npm test --prefix apps/desktop electron/windows-aro-path.test.ts src/aro.test.ts electron/preload-flags.test.ts src/lib/hermes-open-target.test.ts
# Result: 4 test files passed (14 passed) in 2.43s

# Desktop billing settings Vitest suite
npm test --prefix apps/desktop src/app/settings/billing/index.test.tsx
# Result: 1 test file passed (22 passed) in 28.36s
```

---

## 3. Orbit Integration & Status
- **Orbit Project:** `aro` at `E:\Projects\SamjuniorsProducts\Aro`.
- **Milestone:** `M-REBRAND — Deep Rebrand & Dual-Resolution Rollout`.
- **Milestone Gate:** `M-REBRAND-COMPLETE PASS`.
- **Tasks Accepted:** 7 tasks reviewed and accepted across backend, frontend, devops, writer, and qa roles.
- **Latest Checkpoint Revision:** `2c76ce3f1780f09402e64c62aafa082ea8c4b9c82a452dda792a808473ad5102`.

.cache\m2-test-env\Scripts\python.exe -m pytest -p no:cacheprovider tests/test_hermes_constants.py
# Result: 45 passed, 6 skipped in 8.76s

# Desktop aro barrel vitest
npm test --prefix apps/desktop src/aro.test.ts
# Result: 1 passed in 16.94s

# Desktop windows-aro-path vitest
npm test --prefix apps/desktop electron/windows-aro-path.test.ts
# Result: 1 passed in 2.27s
```

All gates PASS.
