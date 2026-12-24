# Known issues

Known limitations of OLYQA, with workarounds. Report anything else on [GitHub Issues](https://github.com/samjuniors/OLYQA/issues).

## Install and data

- **`olyqa update` can stall if the OLYQA folder is on a branch you made yourself.** The project history was replaced on 23 December 2026, and comparing the old history with the new one never finishes. Press Ctrl+C, run `git checkout main` in the OLYQA folder, then update again. Your branch is kept.
- **The withdrawn 1.0.0 Windows installer can't complete a new installation.** Use the next release instead.
- **OLYQA uses `~/.olyqa`, not `~/.hermes`.** OLYQA never reads an existing Hermes Agent install. To use data from the first beta, set `ARO_HOME` to the old folder or copy its contents into `~/.olyqa`.
- **Some internal names still say Hermes,** for example the `hermes-gateway` service name and some environment variables (`HERMES_*`). They work as expected and will be renamed over time.

## Keys and safety

- **Encrypted API keys on Windows only open on the same Windows account and PC.** After restoring a backup on another PC, enter your keys again. Programs running under your own account can still read them, so use keys with spending limits. To keep keys in plain `.env` instead, set `ARO_SECRET_STORAGE=plaintext`.
- **The command guard is a safety net, not a sandbox.** Review what you approve, and run untrusted code in a container or VM.
- **One-shot mode (`olyqa -z`) skips approval prompts.** Run it only where the agent is allowed to act.

## Desktop app

- **The Windows installer for the desktop app is not code-signed yet, and is currently withdrawn until the next release.** SmartScreen warns when you run it: choose **More info**, then **Run anyway**, and only download it from the GitHub release page.
- **OLYQA Cloud sign-in is not included.**
