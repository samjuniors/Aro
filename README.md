<p align="center">
  <img src="assets/icon-master.svg" width="88" alt="Aro logo">
</p>

<h1 align="center">Aro</h1>

<p align="center">
  <strong>An extensible AI agent for your terminal, desktop, and connected workflows.</strong>
</p>

<p align="center">
  Built by <a href="https://github.com/samjuniors">samjuniors</a>.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-10b981" alt="MIT license"></a>
  <a href="#project-status"><img src="https://img.shields.io/badge/status-active%20development-5b6474" alt="Active development"></a>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/contributions-welcome-2563eb" alt="Contributions welcome"></a>
</p>

<p align="center">
  <a href="#getting-started">Getting started</a> ·
  <a href="#what-aro-does">Capabilities</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

## What is Aro?

**Aro Agent** is a configurable AI agent designed to work across a command-line interface, a native desktop experience, and connected messaging workflows. It brings models, tools, memory, skills, plugins, and task execution together in one extensible system.

Aro's direction is to **own its experience and architecture**: a clear Aro identity, useful defaults, approachable controls, and the flexibility to extend the agent without turning every new capability into a core dependency.

Aro started from [Hermes Agent by Nous Research](https://github.com/NousResearch/hermes-agent). That foundation is acknowledged under the MIT license, but **Aro is developed as its own product**. Upstream improvements and ideas from other open-source projects are evaluated, adapted, and tested selectively; Aro does not automatically mirror their code or user interfaces.

> **Project status:** Active development. The repository contains working agent and application code alongside features and integration work that still require validation. **There is no verified Aro release listed in this repository's GitHub Releases yet.** For now, use the source checkout instructions below rather than third-party installers advertised for a different product.

## What Aro does

| Capability | Where it fits |
| --- | --- |
| **Agent and model execution** | Run conversations with tool access and configurable model providers through the core agent. |
| **CLI and TUI** | Use the agent from the terminal for interactive work, setup, diagnostics, and other commands. |
| **Desktop workspace** | Develop and use a native desktop interface for sessions, tools, project context, and review workflows. The Aro-specific experience is evolving. |
| **Skills and plugins** | Extend behavior through reusable instructions, tools, and integration points rather than a growing monolithic core. |
| **Sessions and context** | Build on the agent's session, search, and memory infrastructure, with persistence behavior depending on configuration. |
| **Delegation and automation** | Support subagents, scheduled work, and gateway-based integrations where configured. |
| **Messaging gateway** | Connect supported messaging platforms to an agent running in your own environment. |

Availability and behavior depend on the selected provider, installed dependencies, host platform, permissions, and whether the relevant capability has completed testing. **Aro Desktop and advanced orchestration features should not be assumed production-ready solely because their source is present.**

### The Aro product family

- **Aro Agent** — the agent runtime, tools, model integrations, and execution logic.
- **Aro CLI** — the terminal entry point and text-based workflows.
- **Aro Desktop** — the native application and Aro workspace experience.
- **Aro Harness** — orchestration and extension capabilities spanning the agent, gateway, tools, and delegated tasks.

These are connected parts of Aro, not separate installations you must all use.

## Getting started

The instructions below set up a **development/source checkout**. They use scripts checked into **this Aro repository**, not the Hermes upstream installation service.

**Requirements:** Git, an internet connection for initial tool/dependency downloads, and a supported Windows, macOS, or Linux development environment. The setup scripts provision the repository's pinned Python/tool environment. For Desktop development, use a Node.js version supported by the root [`package.json`](package.json).

### Linux and macOS

```bash
git clone https://github.com/samjuniors/Aro.git
cd Aro

# Prepare the project-managed development environment
bash ./setup-aro.sh

# Activate it in your current shell
source ./activate

# Configure a model/provider and start the agent
aro setup
aro
```

### Windows (PowerShell)

```powershell
git clone https://github.com/samjuniors/Aro.git
cd Aro

# Prepare the project-managed development environment
.\setup-aro.ps1

# Activate it in this PowerShell session
.\activate.ps1

# Configure a model/provider and start the agent
aro setup
aro
```

The scripts can download pinned tools and dependencies. Review scripts before running them, especially in a sensitive environment. **Do not use `pipx install .` as an alternative:** this checkout's packaging configuration does not support ordinary wheel/sdist distribution.

If a command is unavailable after setup, check that you activated the project environment in the current shell. Use `aro doctor` for diagnostics and consult the setup output for the exact failure.

### Useful commands

```text
aro                 Start the interactive CLI
aro --help          Explore commands and options
aro setup           Configure the agent
aro model           Choose/configure a model
aro doctor          Diagnose the environment
aro gateway         Access gateway commands
```

Command availability can vary with installation and platform. Run `aro <command> --help` for the current version's options.

### Desktop development

To work on the Aro Desktop app from source, first prepare the project environment, then install JavaScript dependencies at the repository root:

```bash
npm install
npm run dev:desktop
```

The Desktop workspace is in [`apps/desktop/`](apps/desktop/). Consult its [build guide](apps/desktop/BUILDING.md) for packaging requirements and platform-specific limitations. A development launch is **not** evidence of a signed, tested end-user installer.

## Architecture

Aro separates the agent runtime from its user-facing interfaces and extension points.

| Source path | Responsibility |
| --- | --- |
| [`agent/`](agent/) and [`providers/`](providers/) | Agent behavior, execution and model-provider integrations. |
| [`tools/`](tools/), [`skills/`](skills/), [`plugins/`](plugins/) | Tools and extensibility. |
| [`aro_cli/`](aro_cli/) and [`ui-tui/`](ui-tui/) | Terminal entry points and text interface. |
| [`apps/desktop/`](apps/desktop/) | Desktop UI, host integration, and packaging. |
| [`aro_bridge/`](aro_bridge/) and [`tui_gateway/`](tui_gateway/) | Interfaces between agent/runtime behavior and application surfaces. |
| [`gateway/`](gateway/) and [`cron/`](cron/) | Connected messaging and scheduled tasks. |
| [`docs/`](docs/) | Product decisions, research, and operating documentation. |

**Compatibility note:** Some internal modules, configuration keys, and developer documents still carry Hermes-era names. They are retained where required for compatibility and are being reviewed as part of Aro's independent evolution. Avoid renaming internal interfaces without tracing callers and migrating persisted data.

## Security and responsible use

Aro can invoke models and tools with access to files, processes, network resources, and connected services. Running an agent with broad permissions can have real consequences.

- Review tool permissions and commands before giving an agent access to sensitive projects.
- Keep API keys and credentials out of commits, logs, and screenshots.
- Prefer sandboxed or isolated execution for untrusted code and external plugins.
- Test potentially destructive changes in disposable workspaces, with backups and rollback available.
- Do not assume prompts or in-process safety checks replace operating-system isolation.

See [`SECURITY.md`](SECURITY.md) for the current inherited security model. Some documentation and internal names are still undergoing Aro-specific alignment.

## Roadmap

Aro's development priorities are organized around:

1. **Reliability first** — verified CI, safe installs, migrations, and a protected source-of-truth branch.
2. **An Aro-native experience** — cohesive Desktop/Web settings, navigation, onboarding, accessibility, and branding.
3. **Selective architecture improvements** — assess upstream and research projects for capabilities Aro actually needs; avoid duplicate frameworks.
4. **Controlled agent improvement** — experiment with tool use, profiles, and evaluation only with reproducible evidence and approval.
5. **Safe releases** — security, cross-surface regression checks, packaging, rollback, and clear maintenance ownership.

The authoritative implementation status, gates, and next steps are in the [Aro master roadmap](.agent/aro-program/MASTER-ROADMAP.md). This README describes direction and entry points, **not a claim that every planned feature is complete**.

## Contributing

Issues, bug reports, documentation improvements, tests, and well-scoped contributions are welcome.

Start with [`CONTRIBUTING.md`](CONTRIBUTING.md) and the repository's [`AGENTS.md`](AGENTS.md) instructions. Some contributor documentation still reflects the upstream foundation; **Aro-specific decisions and the current roadmap take precedence** for this repository.

For code changes:

1. Check existing issues, implementations, and the active roadmap before adding a feature.
2. Create a topic branch from **`AroMain`**, the Aro source-of-truth branch.
3. Keep changes focused, preserve existing functionality, and add appropriate tests.
4. Open a pull request targeting **`AroMain`**, including purpose, verification, risks, and rollback notes.
5. Never bulk-merge upstream projects or remove backend functionality merely to simplify a UI control.

[Browse issues](https://github.com/samjuniors/Aro/issues) · [View pull requests](https://github.com/samjuniors/Aro/pulls)

## Documentation and translations

- [Brand guidelines](docs/brand/BRAND.md)
- [Desktop build and packaging](apps/desktop/BUILDING.md)
- [Operating handbook](docs/operations.md)
- [Chinese README](README.zh-CN.md) · [Spanish README](README.es.md) · [Urdu README](README.ur-pk.md)

**English is the current Aro-specific README.** Translated and inherited documentation may contain older product names or instructions until reviewed.

## License and attribution

Aro Agent is maintained by [samjuniors](https://github.com/samjuniors) and is derived from [Hermes Agent](https://github.com/NousResearch/hermes-agent) by Nous Research.

Licensed under the **MIT License**. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE) for the required original copyright and attribution. Aro's product identity is separate from Hermes; original licensing and provenance remain acknowledged.
