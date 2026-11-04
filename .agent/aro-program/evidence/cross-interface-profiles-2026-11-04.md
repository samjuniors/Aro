# Evidence: Cross-Interface Agent Profiles Sync Audit & Implementation

**Date:** 2026-11-04  
**Status:** Implemented & Verified; Backlog Rank 6 / P18 Slice 1 Complete.  
**Repository State:** `samjuniors/Aro:aro/P18-agent-profiles` based on `AroMain` @ `7236de8711`.  
**Environment:** Windows x64, Node v24.20.0, Vitest v4.1.10.

---

## 1. Objectives & Safety Boundaries
- Unified agent profile selection across Desktop and CLI/TUI/Web surfaces.
- Maintained zero runtime coupling between profile directories (no shared config, credentials, or databases).
- Implemented dual-write synchronization from Desktop profile choice to sticky `~/.hermes/active_profile`.
- Preserved window-scoped overrides (`defaultRoute`, `WindowConnectionRoute`) and multi-backend pool isolation.

---

## 2. Code Changes
1. **`apps/desktop/electron/desktop-profile.ts`**:
   - Extended `createDesktopProfilePreferences` options with `onActiveProfileChanged?: (profile: string | null) => void`.
   - Wired `onActiveProfileChanged` callback into `remember(name)` so any primary desktop profile change propagates immediately.
2. **`apps/desktop/electron/main.ts`**:
   - Implemented `onActiveProfileChanged` in `desktopProfilePreferences`:
     - If `profile` is non-null and not `"default"`: writes `${profile}\n` to `path.join(HERMES_HOME, 'active_profile')`.
     - If `profile` is null or `"default"`: unlinks `active_profile` if it exists.
   - Non-fatal catch prevents filesystem or concurrency issues from blocking desktop startup.
3. **`apps/desktop/electron/desktop-profile.test.ts`**:
   - Added unit test asserting `onActiveProfileChanged` fires with `['coding', null]` on explicit `remember()` calls.
4. **`docs/research/41-cross-interface-agent-profiles.md`**:
   - Completed research audit of storage boundaries, CLI/Desktop/TUI routing contracts, and synchronization architecture.

---

## 3. Test & Verification Evidence
1. **`desktop-profile.test.ts`**:
   - Command: `node ../../node_modules/vitest/vitest.mjs run electron/desktop-profile.test.ts`
   - Result: `6 passed (6) in 2.52s, exit 0`.
2. **`desktop-profile-mutation.test.ts`**:
   - Command: `node ../../node_modules/vitest/vitest.mjs run electron/desktop-profile-mutation.test.ts`
   - Result: `18 passed (18) in 3.42s, exit 0`.
3. **Desktop Full Typecheck**:
   - Command: `npm --prefix apps/desktop run typecheck`
   - Result: `exit code 0` (clean across renderer, electron main, preload, and e2e configs).

