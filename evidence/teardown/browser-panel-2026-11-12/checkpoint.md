# Browser panel evidence — 2026-11-12

- Codex was observed through Computer Use screenshots and accessibility results in this chat. Complete state coverage and animation timings were not captured.
- Production target: `apps/desktop/src/app/chat/right-rail/preview-pane.tsx`; the gallery iframe component was not modified.
- Screen capture attempts for packaged Aro were denied. After the owner opened the development Electron window, `sky.list_windows` returned title Aro, window 264602, under the desktop workspace's `electron.exe`. `sky.get_window_state` was denied: "Computer Use was not approved to use Electron". The window was not operated through another provider.
- Browser Use rejected the local rehearsal origin `http://127.0.0.1:5186`. User opening that URL is not recorded as a successful authorized browser inspection.
- Log source: profile-aware `HERMES_HOME/logs/desktop.log`. At 11:08:22 on November 12, the backend reported `No module named 'pydantic_core._pydantic_core'` and exited before port announcement.
- Reproduction: the checkout's `.venv` reported Python 3.11.15; after importing `hermes_bootstrap`, `pydantic_core` resolved inside the PM-selected Python 3.14 generation and its native import failed.
- Control: PM's `project_python` identified a Python 3.14.7 generation. Native `pydantic_core`, FastAPI and Uvicorn imports succeeded through the installation-bound runtime command; the published `hermes.cmd --version` identified this checkout and Python 3.14.7.
- The real TypeScript `resolveDevelopmentBackend` selected this checkout's `.hermes/bin/hermes.cmd`; executing that resolved command reported Python 3.14.7. The live desktop log recorded port 50102 and backend ready at 11:38:16 on November 12.
- Fix: `resolveDevelopmentBackend` reuses the validated same-root PM launcher before historical checkout venvs, retaining explicit interpreter overrides. Both Electron source branches call it.
- Interaction regressions: draft copying failed before focus-group retention; keyboard zoom had no registered menu items. Both tests passed after the fixes. Address dismissal now transfers focus through `onCloseAutoFocus`.
- Final verification: 107 tests passed across six selected browser/startup suites; one POSIX-only test was skipped on Windows. Full typecheck, scoped ESLint, `git diff --check` and the Impeccable mechanical detector passed. The launcher fixture is selection proof; real native import verification is the separate control above.
- Earlier session checks: 77 browser-related and 32 supporting tests, full typecheck and scoped lint passed before the latest fixes. Those results are historical within this task and do not cover later edits.
- The first production compilation refused publication because build inputs changed during compilation. It did not update the packaged executable from November 5.
- Final production compilation succeeded. `scripts/build/freshness.mjs` returned true for `apps/desktop/dist`. Build log: `apps/desktop/build/browser-panel-build.log`. The existing November 5 packaged executable was not replaced.
- The Orbit rehearsal server has exited with an EBUSY watcher error while native build artifacts were staged; port 5186 was not ready at the final status check. It was not reopened through another browser provider.
- Finish review disposition: **fix**. Complete reference feature coverage and visual/native acceptance remain unfinished. Fixed-width device labels were corrected to localized preset names.

No live visual pass, exact-parity claim, commit, push, installation, privacy change or Codex backend inspection is recorded.
