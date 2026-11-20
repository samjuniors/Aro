<p align="center">
  <img src="assets/icon-master.svg" width="92" alt="Aro logo">
</p>

<h1 align="center">Aro</h1>
<p align="center"><strong>Your AI agent workspace. Built for focused work, flexible models, and useful tools.</strong></p>
<p align="center">An independent project by <a href="https://github.com/samjuniors">samjuniors</a>.</p>

<p align="center">
  <a href="LICENSE">MIT License</a> ·
  <a href="INSTALL.md">Installation</a> ·
  <a href="docs/RELEASING.md">Releases</a> ·
  <a href="https://github.com/samjuniors/Aro/issues">Support</a>
</p>

## Overview

Aro combines an AI agent runtime with a native desktop workspace. It brings conversations, projects, tools, providers, skills, and agent execution into one environment while keeping model and integration choices configurable.

**Primary product:** Aro Desktop for Windows, with a Python agent runtime underneath. The repository also includes CLI, web, gateway, and platform-compatibility code. These auxiliary surfaces are maintained selectively and are not all independently supported products.

Aro owns its visual design, product decisions, releases, and support. Its desktop direction is a clean, keyboard-friendly experience influenced by modern development tools, with deliberate spacing, accessible interactions, and restrained branding.

## Current release status

**Public prerelease, not a production-stable build.** [Aro Desktop v1.0.0-beta.1](https://github.com/samjuniors/Aro/releases/tag/v1.0.0-beta.1) was published on November 17, 2026. Its Windows installer asset is incorrectly labeled `Aro-0.0.0-x64-setup.exe`; that version discrepancy must be resolved and the package retested before it is promoted or advertised as production-ready.

See [Releases](https://github.com/samjuniors/Aro/releases) for published artifacts and [release policy](docs/RELEASING.md) for the acceptance gates. A release appearing on GitHub is **not** proof of code-signing, updater compatibility, or end-user acceptance.

## Capabilities

| Area | What it provides |
| --- | --- |
| Desktop workspace | Native Electron interface for conversations, navigation, and project work |
| Agent runtime | Tool-capable model sessions with configurable providers |
| Browser and computer tools | Integrated execution surfaces subject to their own permissions and test coverage |
| Skills and plugins | Extensible tasks, tools, and integrations |
| Sessions and context | Persistent workspace data, search, and related runtime services |
| Automation and delegation | Agent handoffs, scheduling, and gateways where configured |

Individual features may be experimental, provider-dependent, or restricted by the host. Consult the current application and its tests rather than assuming every source module is release-ready.

## Get started from source

The current reproducible path for development is a source checkout. These commands use Aro's own scripts.

### Windows (PowerShell)

```powershell
git clone https://github.com/samjuniors/Aro.git
cd Aro
.\setup-aro.ps1
.\activate.ps1
aro setup
aro
```

For the Windows desktop development app:

```powershell
npm ci
npm run dev:desktop
```

Use a compatible Node.js version as specified by [package.json](package.json). Some setup steps download pinned dependencies. Do not put API keys in Git commits.

### Other development platforms

The agent can also be bootstrapped with `bash ./setup-aro.sh` followed by `source ./activate`. Native desktop build and acceptance coverage varies by platform; Windows is the current Aro product priority.

See [INSTALL.md](INSTALL.md) for prerequisites, safe setup, and troubleshooting and [Desktop build notes](apps/desktop/BUILDING.md) for packaging details.

## Project structure

| Location | Purpose |
| --- | --- |
| [apps/desktop/](apps/desktop/) | Electron desktop and application UI |
| [agent/](agent/), [providers/](providers/) | Agent execution and model providers |
| [tools/](tools/), [skills/](skills/), [plugins/](plugins/) | Extensible capabilities |
| [aro_cli/](aro_cli/), [aro_bridge/](aro_bridge/) | CLI and host integration |
| [gateway/](gateway/), [cron/](cron/) | Optional messaging and scheduled tasks |
| [docs/](docs/) | Product, engineering, and operational guidance |

Some internal names and package identifiers are inherited compatibility contracts. They are **not** alternative product branding; changing them requires dependency and data-migration verification.

## Safety and privacy

Aro can execute tools with access to local files, shell commands, browsers, and external services. Grant only the access needed; review destructive actions; isolate untrusted code; keep secrets out of reports and logs. See [SECURITY.md](SECURITY.md) to report a vulnerability privately.

## Development and support

- [Contributing](CONTRIBUTING.md) — Aro-specific development and pull request process
- [Issues](https://github.com/samjuniors/Aro/issues) — bugs, setup problems, and feature proposals
- [Release process](docs/RELEASING.md) — versioning, build validation, publication, and rollback
- [Product roadmap](.agent/aro-program/MASTER-ROADMAP.md) — development gates and acceptance status

Development targets `AroMain`, the repository's default branch. New work belongs on focused branches and goes through CI and review before merging.

## License and acknowledgments

Aro is maintained by samjuniors and derives part of its agent-runtime foundation from [Hermes Agent by Nous Research](https://github.com/NousResearch/hermes-agent). MIT license obligations and source attribution are preserved in [LICENSE](LICENSE) and [NOTICE](NOTICE). Aro's branding, roadmap, and releases are independent.
