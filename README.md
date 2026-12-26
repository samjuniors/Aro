<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/olyqa-horizontal-dark-accent.svg">
    <img src="assets/brand/olyqa-horizontal-light-accent.svg" width="320" alt="OLYQA">
  </picture>
</p>

<p align="center">
  <strong>A local-first AI coding agent for your terminal and Windows desktop. Bring any model.</strong>
</p>

<p align="center">
  <a href="https://github.com/samjuniors/OLYQA/actions/workflows/ci.yaml"><img alt="CI" src="https://github.com/samjuniors/OLYQA/actions/workflows/ci.yaml/badge.svg?branch=OLYQA"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <img alt="Python 3.11+" src="https://img.shields.io/badge/python-3.11%2B-3776AB.svg">
  <img alt="Windows, macOS, Linux" src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg">
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#quickstart">Quickstart</a> ·
  <a href="#why-olyqa">Why OLYQA</a> ·
  <a href="#power-users">Power users</a> ·
  <a href="#safety">Safety</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="docs/user/SUPPORT.md">Support</a>
</p>

---

OLYQA is a software-development agent that works in your repository. You describe a task in plain language, and OLYQA reads the code, edits files, runs commands and tests, and shows you what it changed. It runs on your machine, keeps its data on your machine, and works with the model provider you choose.

```text
$ cd my-project
$ olyqa
> The signup form accepts empty emails. Find the bug, fix it, and add a test.
```

> **The next OLYQA release is being prepared.** There is no desktop installer to download right now; it will return to the [Releases page](https://github.com/samjuniors/OLYQA/releases) (see [Desktop app](#desktop-app)). The CLI and terminal UI (`olyqa`, `olyqa --tui`) install from this repository. This is early software, so expect rough edges, and please [report them](https://github.com/samjuniors/OLYQA/issues).

## Why OLYQA

- **Use any model, with your own account.** OLYQA has built-in support for Anthropic, OpenAI, Google Gemini, xAI, DeepSeek, OpenRouter, Amazon Bedrock, Google Vertex, Azure AI Foundry and about 30 other providers. It also works with local models through any OpenAI-compatible server, such as Ollama, LM Studio, vLLM or llama.cpp. You can switch models at any time, set a **fallback chain** for when a provider fails, and pool several keys for one provider.
- **Local-first and private by default.** Sessions, memory and settings stay on your computer. OLYQA sends no telemetry by default, and it talks only to the model and services you configure.
- **You stay in control.** OLYQA asks before it runs a risky command, and **Plan mode** lets it explore and write a plan without changing anything. File edits are checkpointed so you can roll back, and you can run an agent in an isolated **git worktree** (`olyqa -w`) so parallel tasks don't collide. When the agent reads a common credentials file, the secrets in it are masked.
- **Fits the setup you already have.** OLYQA reads your project's `AGENTS.md`, `CLAUDE.md` and `.cursorrules`. It connects to any **MCP** server, and it can also run as an MCP server itself. It speaks the **Agent Client Protocol** (`olyqa acp`) for editors that support it. If you already use another supported coding agent, `olyqa import-agent` can bring over its supported instructions, permission allowlists, MCP servers and skills. It never imports credentials.
- **Built for scripts and CI.** `olyqa -z "task"` runs one task and prints only the answer. `--usage-file` writes a JSON report of tokens and estimated cost, even when the run fails.
- **Extensible.** Add skills (reusable instructions and scripts), plugins, shell hooks and scheduled jobs.
- **Open source.** MIT licensed. Read the code, change it, run it anywhere.

## Supported platforms

| App | Windows 10 and 11 | macOS | Linux |
| --- | --- | --- | --- |
| Command line and terminal UI (`olyqa`, `olyqa --tui`) | Yes | Yes | Yes |
| Desktop app | Yes (installer not code-signed yet) | Not released | Preview (unsigned AppImage) |

A web app and mobile apps are planned for later. Releases use free tooling only, so there are no paid Apple or Windows signing certificates yet.

## Install

**You need:** Windows 10 or 11, macOS, or Linux; [Git](https://git-scm.com/downloads); and an API key for a model provider, or a local model server. The setup script downloads its own pinned Python and Node, so you don't need to install them first.

### Windows (PowerShell)

```powershell
git clone -b main https://github.com/samjuniors/OLYQA.git
cd OLYQA
.\setup-olyqa.ps1
.\activate.ps1
```

### macOS and Linux

```bash
git clone -b main https://github.com/samjuniors/OLYQA.git
cd OLYQA
bash ./setup-olyqa.sh
source ./activate
```

The `main` branch holds released versions. Setup puts the `olyqa` command on your PATH. To check that everything is ready, run `olyqa doctor`. If something goes wrong, see [INSTALL.md](INSTALL.md).

## Quickstart

**1. Connect a model.** Run the setup wizard and pick a provider:

```bash
olyqa setup
```

It asks for your API key, or for the address of your local model server. To change models later, run `olyqa model`.

**2. Start working in a project.**

```bash
cd path/to/your/project
olyqa          # interactive prompt
olyqa --tui      # full-screen terminal UI
```

Then ask for what you need. For example:

- `Explain how authentication works in this repo.`
- `Add input validation to the /signup endpoint and write tests for it.`
- `Run the test suite and fix whatever fails.`
- `Review my uncommitted changes for bugs.`

**3. Pick up where you left off.**

```bash
olyqa -c                 # resume your most recent session
olyqa sessions browse    # find and open an earlier session
```

Inside a session, type `/help` to list slash commands.

### Everyday commands

| Command           | What it does                                       |
| ----------------- | -------------------------------------------------- |
| `olyqa`           | Start an interactive session in the current folder |
| `olyqa --tui`     | Start the full-screen terminal UI                  |
| `olyqa -z "task"` | Run one task and print only the final answer       |
| `olyqa -c`        | Resume your last session                           |
| `olyqa -w`        | Work in an isolated git worktree                   |
| `olyqa model`     | Choose your default model and provider             |
| `olyqa doctor`    | Check your setup                                   |
| `olyqa update`    | Update OLYQA                                       |
| `olyqa --help`    | List every command                                 |

## Power users

### Configuration

Settings live in `~/.olyqa/config.yaml`, and secrets in `~/.olyqa/.env`. On Windows the folder is `%LOCALAPPDATA%\olyqa`. Set `ARO_HOME` to use another folder.

```bash
olyqa config                  # show the current configuration
olyqa config edit             # open it in $EDITOR
olyqa config set <key> <value>
```

[cli-config.yaml.example](cli-config.yaml.example) documents every option.

### Models and providers

```bash
olyqa model                         # choose a default model and provider
olyqa -m <model> --provider <name>  # override both for one run
olyqa --reasoning high              # set reasoning effort for one run
olyqa fallback add                  # add a provider to try when the main one fails
olyqa auth add <provider>           # pool another key or sign-in for a provider
```

For a local model, run `olyqa model`, choose a custom endpoint, and enter its address, for example `http://localhost:11434/v1` for Ollama.

### Approvals

Switch with `/approvals <mode>` in a session, or set `approvals.mode` in `config.yaml`:

- `manual` (default for new installs): OLYQA asks before every flagged command and before each file edit, showing the diff.
- `accept_edits`: file edits go through without asking; flagged commands still ask.
- `smart`: a fast model approves commands it judges low-risk and asks you about the rest.
- `plan`: read-only. OLYQA can explore the code and write a plan to `.aro/plans/`, but it can't change anything else.
- `off`: no prompts, the same as `--yolo`. Use it only in a sandbox.

### Project instructions, skills and hooks

- **Project instructions:** OLYQA loads `AGENTS.md` files from the git root down to the current folder, plus `CLAUDE.md` and `.cursorrules`. `--ignore-rules` skips them for one run.
- **Skills:** `olyqa skills` searches, installs and manages skills. `olyqa -s <skill>` preloads one.
- **Hooks:** run shell scripts on agent events. See `olyqa hooks --help`.
- **Scheduled jobs:** `olyqa cron` runs prompts on a schedule.

### MCP and editors

```bash
olyqa mcp add       # connect an MCP server
olyqa mcp list      # list configured servers
olyqa mcp serve     # run OLYQA as an MCP server
olyqa acp           # run OLYQA as an Agent Client Protocol server for your editor
```

### Automation and CI

```bash
olyqa -z "Update the changelog for the last release" --usage-file usage.json
```

`-z` loads tools, rules and `AGENTS.md` as usual. One-shot mode skips approval prompts, so run it only where the agent is allowed to act, such as a CI container.

### Profiles and troubleshooting

- `olyqa -p <profile> <command>` runs any command against a separate, isolated OLYQA home.
- `olyqa --safe-mode` starts with every customization off: user config, rules, plugins and MCP servers.
- `olyqa logs -f` follows the agent log. `olyqa dump` prints a setup summary you can paste into a bug report.

## Safety

OLYQA can read and write files, run shell commands and use a browser, with the same permissions as your user account. To stay safe:

- Keep approvals on `manual` until you trust a workflow. The command guard is a safety net, not a sandbox.
- Run untrusted code in a container or VM.
- Use provider keys with spending limits.
- Review changes before you commit them.

On Windows, OLYQA stores provider keys encrypted for your Windows account. To report a vulnerability, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Desktop app

OLYQA Desktop is a native Windows app built from [apps/desktop](apps/desktop/). Download the installer from the [Releases page](https://github.com/samjuniors/OLYQA/releases). It is not code-signed, so SmartScreen warns when you run it.

The installer is not code-signed yet, so Windows shows a **"Windows protected your PC"** warning when you open one. Check that you downloaded it from this repository's Releases page, then choose **More info** and **Run anyway**. Your settings and sessions are stored in `%LOCALAPPDATA%\olyqa`, the same folder the `olyqa` command uses, and are kept when you update.

To build the app from source, see [apps/desktop/BUILDING.md](apps/desktop/BUILDING.md).

## Help and support

- [Install guide](INSTALL.md) and [known issues](docs/user/KNOWN-ISSUES.md)
- [How to get help or report a bug](docs/user/SUPPORT.md)
- [Privacy](docs/user/PRIVACY.md) and [security policy](SECURITY.md)

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Development happens on the `OLYQA` branch; `main` holds released versions.

| Folder | Contents |
| --- | --- |
| [agent/](agent/) | Agent loop, prompts and model adapters |
| [tools/](tools/) | Built-in tools: files, terminal, browser, search, delegation |
| [aro_cli/](aro_cli/) | The `olyqa` command |
| [ui-tui/](ui-tui/) | Terminal UI |
| [plugins/](plugins/) | Model providers and optional integrations |
| [skills/](skills/) | Bundled skills |
| [apps/desktop/](apps/desktop/) | Windows desktop app |
| [docs/](docs/) | Design records and the [release process](docs/RELEASING.md) |

## License and acknowledgments

OLYQA is released under the [MIT License](LICENSE). The OLYQA name and logo are described in [docs/brand/BRAND.md](docs/brand/BRAND.md). OLYQA is an independent project and is not affiliated with Nous Research, Anthropic or OpenAI.

Credits: OLYQA builds on the open-source [Hermes Agent](https://github.com/NousResearch/hermes-agent) by Nous Research (MIT); see [NOTICE](NOTICE).
