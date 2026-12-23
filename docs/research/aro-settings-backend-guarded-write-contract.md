# Aro Settings — real backend conditional writes (S1/S3 completion slice)

**Status:** The integrated candidate passed the guarded-write tests and focused Windows Desktop journeys. The full acceptance gate remains open. See the [Windows QA evidence](../../.agent/aro-program/evidence/settings-companion-windows-2026-11-11.md).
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
- A failed save is visible with a "Reload latest" action. A successful backend read after confirmation replaces the draft. If the refresh fails, the draft and recovery action remain available even when the query still has cached data.
- Import shape validation and sensitive full-export warnings from existing source PRs remain in place; no new unredacted logs or analytics fields were added.

## Test coverage

- `tests/test_aro_config_write_guard.py`: pure Python conflict semantics, secret-safe errors, absent/null/bool distinctions, extension keys, malicious/duplicate/oversized preconditions.
- `tests/aro_cli/test_aro_desktop_config_conditional_write.py`: actual FastAPI `GET /api/config/schema` and `PUT /api/config` via isolated `HERMES_HOME` and authenticated TestClient: legacy route, stale 409, unrelated write preserved, invalid precondition 400.
- `apps/desktop/src/app/settings/config-write-guards.test.ts`: expected-field diff, dotted keys, new cache merge, unsafe patch rejection.
- `apps/desktop/src/api/config-route-binding.test.ts`: scope-aware request body and legacy compatibility.
- `apps/desktop/src/app/settings/config-settings.test.tsx` covers advertised conditional PUT support and recovery after a rejected save. A failed reload preserves the draft until a successful retry.

## Settings ownership

| Desktop page | Runtime owner and acceptance scope |
| --- | --- |
| Overview and search | Settings navigation and the descriptor adapter. The adapter consumes the backend schema and can reveal an explicitly requested inactive Voice field without selecting its provider. |
| Models and providers | Profile-scoped config and the existing provider discovery and setup APIs. The Windows journey writes to selected profiles on two isolated gateways and verifies both default profiles. The provider fixture serves local model discovery. |
| Connections and profiles | Electron connection manager and the selected backend's profile API. The gateway/profile pair determines the editor and schema identity. |
| Appearance and Companion | Device theme and Companion presentation stores. Artwork and activity come from the existing Petdex runtime. Opening the pop-out voice panel requires a separate user action to begin capture. |
| Voice | Profile config and the existing STT, TTS and live voice owners. The local visibility toggle controls presentation. Native audio permission, capture and playback are separate acceptance checks. |
| Chat, Workspace and Advanced | Profile config for runtime fields. Git preferences, developer disclosures and window preferences are device controls. Git and developer preferences remain available during a backend read failure. |
| Safety, permissions and Vault | Profile config supplies saved preferences. The running agent and gateway resolve policy. Vault has a dedicated gateway owner bound to the selected profile. |
| Memory, Tools and Skills | Memory configuration and provider panels use the selected backend. Tools and skills link to the existing capability and plugin owners. Runtime activation and managed-policy behavior still need acceptance. |
| Keys and notifications | Profile credential APIs own Keys. Desktop notification and completion-sound stores own notification preferences. OS delivery remains a separate check. |
| Sessions, shortcuts, About and billing | Sessions use profile APIs and Electron for native controls. Shortcut bindings are device preferences. About reads update and version state. Billing has its own provider integration. These paths need separate runtime acceptance where applicable. |

## Gate / limitations

- The focused Windows run covers the real backend config API, profile switching, Appearance, export confirmation and Voice routing. Broader Web/CLI parity and full Windows acceptance remain open. GitHub declined to start CI jobs because of the account's payment or spending limit.
- The backend's in-process `_CONFIG_MUTATION_LOCK` guarantees atomic check vs other writes through the same server. External CLI **processes** writing directly to disk are detected if they finish before the check; the existing file writer does not provide a universal cross-process transaction lock. Do **not** claim absolute serializability across multiple independent processes.
- Other standalone model/provider/agent controls that call different APIs retain their existing behavior. This does not implement a universal managed-policy precedence inspector or remove existing agent extensions.
- Before shipping, test all supported profiles and multiple active connections (A → B → A), backend/dashboard auth, managed mode, config migrations, voice and pet, read-only policy, old runtime fallback and deep-linked settings. No claim that a saved permission preference equals an enforced policy.

**Merge and release remain blocked until tests and founder acceptance. Keep Aro branded independently of legacy Hermes modules.**
