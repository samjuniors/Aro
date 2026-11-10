# Aro Settings — real backend conditional writes (S1/S3 completion slice)

**Status: SOURCE IMPLEMENTED, TESTS WRITTEN, NOT VERIFIED ON ARO RUNTIME.**
Parent chain: [Settings S0–S4 integration PR #34](https://github.com/samjuniors/Aro/pull/34) → [Settings UI PR #35](https://github.com/samjuniors/Aro/pull/35) → [Companion/Wisp PR #36](https://github.com/samjuniors/Aro/pull/36) → **this branch**.

## Existing backend contracts reused

- `GET /api/config` remains the profile-scoped, normalized config record; no second settings database.
- `GET /api/config/schema` continues to advertise backend types and dynamically installed provider options. Aro backends now advertise `capabilities.conditional_config_updates=true`.
- `PUT /api/config` keeps the same partial deep-merge/update behavior and profile scope. **Optional** `expected_fields` in the existing request carries a list of edited leaf paths and their original GET values.
- The route checks those fields against the latest effective config *under the existing server config mutation lock*, before saving. A stale edited field returns **409**, malformed/unsafe path checks **400**. The message never includes field names or credential values. An unrelated CLI/agent edit remains untouched.
- Legacy remote runtimes that do not advertise the capability continue receiving the original request payload. UI does **not** falsely promise conflict protection on those servers.

## Frontend wiring

- `saveHermesConfig` passes optional expectations through its EXISTING routed Desktop API, preserving connection/profile binding and compat with existing callers.
- New `expectedConfigFields()` builds field-level expectations from the page's original GET snapshot and its actual diff. No entire old config is sent back as a precondition; dotted extension keys are safe (array paths).
- `ConfigSettings` enables guarded writes only when the connected backend advertises support; it still serializes its autosave queue and keeps the "Applies to" selected profile. Cache updates merge the committed patch into the newest cached record instead of painting a stale full snapshot over newer sibling fields.
- A failed save is visible with an explicit "Reload latest" action and confirmation before discarding the local unsaved draft. It never silently retries a rejected stale write.
- Import shape validation and sensitive full-export warnings from existing source PRs remain in place; no new unredacted logs or analytics fields were added.

## Tested in source (test files committed, execution pending)

- `tests/test_aro_config_write_guard.py`: pure Python conflict semantics, secret-safe errors, absent/null/bool distinctions, extension keys, malicious/duplicate/oversized preconditions.
- `tests/aro_cli/test_aro_desktop_config_conditional_write.py`: actual FastAPI `GET /api/config/schema` and `PUT /api/config` via isolated `HERMES_HOME` and authenticated TestClient: legacy route, stale 409, unrelated write preserved, invalid precondition 400.
- `apps/desktop/src/app/settings/config-write-guards.test.ts`: expected-field diff, dotted keys, new cache merge, unsafe patch rejection.
- `apps/desktop/src/api/config-route-binding.test.ts`: scope-aware request body and legacy compatibility.
- `apps/desktop/src/app/settings/config-settings.test.tsx`: advertised capability causes conditional PUT; rejected save shows reload UI.

## Gate / limitations

- **Not executed**: Python pytest, TypeScript/vitest, lint, Windows Desktop, Web/CLI parity or CI. GitHub Actions has failed in initial runner jobs on previous Settings PRs; both Windows PCs were last offline.
- The backend's in-process `_CONFIG_MUTATION_LOCK` guarantees atomic check vs other writes through the same server. External CLI **processes** writing directly to disk are detected if they finish before the check; the existing file writer does not provide a universal cross-process transaction lock. Do **not** claim absolute serializability across multiple independent processes.
- Other standalone model/provider/agent controls that call different APIs retain their existing behavior. This does not implement a universal managed-policy precedence inspector or remove existing agent extensions.
- Before shipping, test all supported profiles and multiple active connections (A → B → A), backend/dashboard auth, managed mode, config migrations, voice and pet, read-only policy, old runtime fallback and deep-linked settings. No claim that a saved permission preference equals an enforced policy.

**Merge and release remain blocked until tests and founder acceptance. Keep Aro branded independently of legacy Hermes modules.**
