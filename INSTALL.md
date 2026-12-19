# Install OLYQA

This guide installs the OLYQA command-line agent and terminal UI (`aro`, `aro --tui`). For a short overview, see the [README](README.md#install).

## Requirements

- Windows 10 or 11, macOS, or Linux (x86_64 or arm64)
- [Git](https://git-scm.com/downloads)
- About 3 GB of free disk space for the runtime and its tools
- An API key for a model provider, or a local model server such as Ollama or LM Studio

You don't need to install Python or Node yourself. The setup script downloads pinned, checksum-verified copies into OLYQA's own environment.

## Windows (PowerShell)

```powershell
git clone https://github.com/samjuniors/Aro.git
cd OLYQA
.\setup-aro.ps1
.\activate.ps1
aro setup
aro doctor
```

Setup publishes the `aro` command in `%LOCALAPPDATA%\aro\bin` and adds that folder to your user `PATH`.

If PowerShell refuses to run the script, allow local scripts for your user first:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## macOS and Linux

```bash
git clone https://github.com/samjuniors/Aro.git
cd OLYQA
bash ./setup-aro.sh
source ./activate
aro setup
aro doctor
```

Setup publishes the `aro` command in `~/.local/bin`. If your shell can't find `aro` in a new terminal, add that folder to your `PATH`.

## First run

1. `aro setup` asks for a model provider and its API key, or for the address of a local model server.
2. `aro doctor` checks the install and lists anything left to fix. `aro doctor --fix` fixes what it can.
3. `cd` into a project and run `aro` (or `aro --tui`).

## Update

```bash
aro update
```

## Uninstall

```bash
aro uninstall
```

Your data stays in `~/.aro` (Windows: `%LOCALAPPDATA%\aro`) until you delete that folder. It holds your settings, sessions and keys.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| `aro: command not found` | Open a new terminal, or run `source ./activate` (PowerShell: `.\activate.ps1`) from the OLYQA folder. |
| Setup fails while downloading | Check your network or proxy, then run the setup script again. |
| The model doesn't answer | Run `aro doctor`, then `aro model` to check the provider, model name and key. |
| Something else | Run `aro logs errors` and `aro dump`, then [open an issue](https://github.com/samjuniors/Aro/issues/new/choose) with the output. Remove any keys or private paths first. |

Known problems and workarounds are listed in [docs/user/KNOWN-ISSUES.md](docs/user/KNOWN-ISSUES.md).
