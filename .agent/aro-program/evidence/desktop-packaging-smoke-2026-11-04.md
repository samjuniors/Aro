# Evidence: Desktop Packaging Smoke & Windows Binary Verification

**Date:** 2026-11-04  
**Status:** Packaged & Verified; Phase 16 / Track C Dry-Run Complete: **PASS**.  
**Repository State:** `samjuniors/Aro:aro/P18-agent-profiles` @ `eebea44b1b`.  
**Environment:** Windows x64 (OS 10.0.26300), Node v24.20.0, npm 12.0.2, Electron 40.10.2, electron-builder 27.0.0-alpha.6.

---

## 1. Packaging Command & Execution
- **Command:** `npm --prefix apps/desktop run pack`
  - Internal pipeline: `node scripts/build.mjs` (Vite client bundling + electron-main compilation + preload scripts) -> `node scripts/run-electron-builder.mjs -- --dir --publish never`.
- **Exit Code:** `0` (duration: ~2m 50s).

---

## 2. Bundled Artifact Verification
- **Output Target:** `apps/desktop/release/win-unpacked/`
- **Primary Executable:** `Aro.exe`
  - **Size:** 213,933,056 bytes (213.9 MB)
  - **Identity:** Stamped with Aro product identity (`productName: "Aro"`, `AppId: "com.samjuniors.aro"`) and emerald desktop icon (`apps/desktop/assets/icon.ico`).
  - **ASAR Integrity:** Executable resource integrity embedded in `resources/app.asar`.
- **Native Binaries & Drivers (win32-x64):**
  - `node-pty` (`winpty-agent.exe`, `OpenConsole.exe`).
  - `get-windows` helper.
  - Native HUD monitor: `hud-modifier-monitor.exe`.
- **PE Security & Signature Scans:**
  - 20 Portable Executables (PEs) scanned.
  - 0 dangling certificate tables detected.
  - Binaries signed via `signtool.exe`.

---

## 3. Smoke Assessment
The standalone unpacked directory `release/win-unpacked` is fully self-contained with Chromium resources (`icudtl.dat`, `ffmpeg.dll`, `v8_context_snapshot.bin`, Angle/Vulkan drivers), Electron runtime, and pre-compiled application bundle.
