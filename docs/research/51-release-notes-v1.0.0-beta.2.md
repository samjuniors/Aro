# Research 51: Release Notes & Rollback — Aro Desktop `v1.0.0-beta.2` (DRAFT)

> **Status:** draft for owner review. Not tagged, not published.
> **Base:** `AroMain` plus PR #51 (native boot). Previous release: `v1.0.0-beta.1` (`4f0d178c89`).

## Release notes

### Aro now runs on its own native runtime

Aro Desktop no longer needs the Hermes web server (`hermes serve`) to work.
Chat, sessions, settings, models, skills, cron jobs and session maintenance now
run through Aro's own background worker, which talks to the app directly with
no local network port.

- **Faster, simpler start:** after the first launch, Aro boots straight into its
  native worker. No local web server is started.
- **Everything in Settings works natively:** configuration and API-key changes,
  model assignment, providers, toolsets, cron and profiles go through the same
  validated handlers as before.
- **Scheduled jobs keep running** without a web server: the desktop's cron
  ticker and auto-archive now run inside the native worker.
- **More resilient:** if the worker crashes mid-reply, the reply ends with a
  clear, retryable error, the worker restarts, and your next message continues
  the same conversation. Your prompt is never silently re-sent.
- **Profiles stay isolated:** each profile runs in its own worker and never sees
  another profile's sessions. Switching profile from the sidebar re-homes chat
  to that profile.
- **Approvals:** command approvals (Run / Reject) work natively, and a denied
  command never runs.

### Other changes

- Native Skills Hub: browse, preview, security-scan, install, update and
  uninstall skills with a confirm-first flow, without the hosted Hermes picker.
- Aro Cloud Gateway foundation (Cloudflare Worker, bring-your-own-key) is in the
  codebase but **not deployed**; nothing in this release contacts it.
- Accessibility: AA contrast fixes for status colours and tinted badges; model
  picker and connection switcher are proper dialogs with search.

### Known limitations

- **First launch on a new machine** installs the agent runtime through the
  existing setup flow, which starts `hermes serve` once. Every later launch is
  native.
- Plugin panels, voice playback and connections to other profiles' sockets
  start `hermes serve` on demand when used.
- Hosted group-chat rooms still require `hermes serve`.
- No automated CI ran on this release (repository CI is on hold); verification
  is local Windows runs, listed below.

## Rollback

- **Per user, no reinstall:** set `ARO_RUNTIME_TRANSPORT=hermes-serve` before
  launching Aro to use the previous `hermes serve` path.
- **Full rollback:** reinstall `Aro-0.0.0-x64-setup.exe` from the
  `v1.0.0-beta.1` release. No data migration happens in beta.2: sessions,
  settings and skills stay in place and remain readable by beta.1.

## Release blockers for the owner

0. **First-run install pulls upstream Hermes, not Aro (also true of beta.1).**
   The non-bundled installer has no runtime; first-run setup runs
   `scripts/install.ps1`, whose source defaults to
   `https://github.com/NousResearch/hermes-agent.git` branch `main` unless
   `HERMES_REPO_URL` is set, and nothing in the desktop sets it. The build's
   install stamp carries no pinned commit (`000000000000 (main) from fallback`).
   So a clean machine installs and runs upstream Hermes `main`, not Aro's
   runtime (no `desktop.rest`, no native services, Nous defaults), which also
   contradicts ADR-0031 §6. `samjuniors/Aro` is private, so pointing the script
   at it would fail an anonymous clone. Options: ship the **bundled** variant
   (`npm run dist:bundled`, runtime inside the installer), or publish Aro's
   runtime source publicly and set it as the install source with a pinned
   commit. The first-run install test was not run for this reason.
1. **Version number.** beta.1 shipped as app version `0.0.0`
   (`Aro-0.0.0-x64-setup.exe`, `latest.yml` version `0.0.0`). If beta.2 is built
   the same way, the auto-updater cannot tell the two apart and beta.1 users
   are never offered beta.2. Recommended: set `apps/desktop/package.json`
   `version` to `1.0.0-beta.2` for this build.
2. **Merge PR #51** (native boot) before building the release installer.
3. **Publishing** (tag `v1.0.0-beta.2`, GitHub prerelease with the installer,
   blockmap and `latest.yml`) is the owner's call.

## Verification (local, Windows)

| Check | Result |
|---|---|
| Native chat e2e (stream, Stop, approve/deny, restart, worker kill, profile isolation, profile switch) | 7/7 pass |
| Acceptance, offline independence, boot, compatibility chat, onboarding e2e | 10/10 pass |
| Desktop unit tests | 4,015 pass (377 files) |
| Python worker tests (`desktop.rest`, `desktop.services.start`) | pass |
| Packaged installer: silent install → native launch → uninstall | see installer section below |

### Installer check (2026-11-26, PR #51 head, NSIS `Aro-0.0.0-x64-setup.exe`, 125 MB)

All launches used an isolated sandbox home; nothing touched the real `~/.hermes`.

| Step | Result |
|---|---|
| Silent install `/S /D=<dir>` | PASS: exit 0, `Aro.exe` present, 386 MB, per-user uninstall entry "Aro 0.0.0" |
| Upgrade install over the existing install | PASS: exit 0 |
| Launch, clean machine (no runtime) | PASS: falls back to the classic first-run setup ("Waiting for first-run setup choice"); no crash, no native worker, no `hermes serve` until the user chooses |
| Launch, runtime present | PARTIAL: native path chosen, `tui_gateway` worker started, **no `hermes serve` process**. Readiness not observed: the stand-in runtime was this source checkout, whose stale dependency stamp makes every worker launch sync dependencies first (`aro_cli/venv_sync.py`). A runtime installed by the real first-run bootstrap has a matching stamp. |
| Silent uninstall `/S /currentuser` | PASS: exit 0, no files left, uninstall entry removed, no processes |

**Test-setup hazard:** never point a test install's `HERMES_HOME/hermes-agent`
at a development checkout. The installed app adopts that folder as its own
self-updating runtime (writes `install-stamp.json`, "source: adoption"), after
which every worker launched from the checkout insists on a dependency sync and
the native e2e lane times out. Removing that git-ignored stamp restores it.

**Not yet verified:** a real first-run install (downloads the runtime) followed
by a native launch on that installed runtime. That needs network access and
the owner's go-ahead, or a run on a clean test machine.

**Build note:** `electron-builder` produced the installer and blockmap, then
failed writing `latest.yml` because no `GH_TOKEN` was set (it builds the
GitHub publisher even with `--publish never`). `latest.yml` is needed for the
auto-updater, so the release build must run with a token, or produce
`latest.yml` another way.
