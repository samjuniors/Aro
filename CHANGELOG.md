# Changelog

This file records notable, user-facing changes to OLYQA.

## [Unreleased]

- Desktop: picking a GitHub repository in the composer starts the task at once, on a new branch from the latest default branch. It no longer asks for a folder; OLYQA keeps its own copy in `olyqa-repos` in your home folder.
- Desktop: **Connectors** has a GitHub card that signs in with a one-time code in the browser. It needs the GitHub CLI (`gh`); without it, the agent offers to install it.
- Desktop: **Cloud** under "Runs on" now works in a GitHub Codespace on your own GitHub account, with nothing copied to your computer. Pick a repository and OLYQA starts its codespace, installs itself there and makes a new branch for the task. The first time in each codespace OLYQA asks for a model there, unless your model key is saved as a [Codespaces secret](https://github.com/settings/codespaces). It uses your account's codespace hours, and GitHub stops it after two quiet hours. The old choice opened a sign-in OLYQA does not offer.
- Fixed SSH connections not finding OLYQA on Linux and macOS machines set up with the 1.0 installer.
- Fixed "Set up GitHub" adding a command that no longer exists.

## [1.0.1] — 2026-12-26

See the [1.0.1 release notes](docs/releases/v1.0.1.md).

- Supported platforms are now stated in the README and docs: the command line and terminal UI on Windows, macOS and Linux, and the desktop app on Windows (unsigned) with a Linux preview. Web and mobile apps are planned.
- Desktop: the right sidebar has a single Threads and Context tab row, and project details moved into Context.
- Desktop: the agent's reasoning is collapsed by default and opens on click. Files read and commands run stay visible.
- Desktop: refreshed the chat panel and sidebar layout, and fixed the setup logo, title bar mark and overlapping hints.
- Desktop: the chat shows what the agent is doing, with a separate motion for thinking, running commands, searching and writing, and an icon for each kind of step.
- Desktop: code projects show the branch's pull request and its checks above the composer.
- Desktop: in code projects the agent writes its task list before it starts, and the composer suggests a next message.
- Terminal UI: redesigned with neutral colours and a `/theme` picker that previews themes live, each in light and dark. The old look is the `classic` theme.
- Setup no longer asks to collect and send usage data.
- Terminal UI: press `a` on a past session in the session picker to archive it, as the desktop app already allows.
- Security: the desktop app moved from Electron 40, which no longer gets security fixes, to Electron 44, and Python and JavaScript packages with known vulnerabilities were updated.
- Command line: `olyqa connectors` lists, connects and removes Nous account connectors, which only the desktop app could manage before.
- Fixed project chats losing their folder in the sidebar and composer.
- Fixed new Nous free accounts starting on a model that is no longer available.
- Fixed a crash when several agents sent their first request at the same time.
- Fixed quitting the desktop app sometimes leaving a background agent process running.
- New installs keep their data in `~/.olyqa` (`%LOCALAPPDATA%\olyqa` on Windows). Updating the desktop app in place keeps using an earlier `~/.aro` (`%LOCALAPPDATA%\aro`). The command-line installer copies your settings, keys, sessions, memories, skills and profiles from there once and leaves it untouched.

## [1.0.0] — 2026-12-22

The first stable OLYQA release. Its Windows installer has been withdrawn; the next release will replace it.

- Released the OLYQA CLI and full-screen terminal UI.
- Published the native Windows desktop application and x64 installer.
- Added broad hosted-model provider support and OpenAI-compatible local model endpoints.
- Added approval modes, read-only planning, checkpointed edits, and isolated Git worktrees.
- Included MCP client/server connectivity and Agent Client Protocol support.
- Included skills, plugins, hooks, scheduled jobs, session management, profiles, and developer automation workflows.
- Improved local credential handling and sensitive-value masking in supported workflows.
- Documented installer signing status and checksum verification for Windows users.

See the [1.0.0 release notes](docs/releases/v1.0.0.md).

## Earlier pre-release history

- [v1.0.0-beta.3](docs/releases/v1.0.0-beta.3.md) — historical Windows desktop pre-release.
- [v1.0.0-beta.2](docs/releases/v1.0.0-beta.2.md) — historical CLI and terminal UI pre-release.

These beta notes are retained as historical records and are superseded by 1.0.0.
