# Install OLYQA

This guide installs the OLYQA command-line agent and terminal UI (`olyqa`, `olyqa --tui`). For a short overview, see the [README](README.md#install).

## Requirements

- Windows 10 or 11, macOS, or Linux (x86_64 or arm64)
- [Git](https://git-scm.com/downloads)
- About 3 GB of free disk space for the runtime and its tools
- An API key for a model provider, or a local model server such as Ollama or LM Studio

You don't need to install Python or Node yourself. The setup script downloads pinned, checksum-verified copies into OLYQA's own environment.

## Windows (PowerShell)

```powershell
git clone -b main https://github.com/samjuniors/OLYQA.git
cd OLYQA
.\setup-olyqa.ps1
.\activate.ps1
olyqa setup
olyqa doctor
```

Setup publishes the `olyqa` command in `%LOCALAPPDATA%\olyqa\bin` and adds that folder to your user `PATH`.

If PowerShell refuses to run the script, allow local scripts for your user first:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## macOS and Linux

```bash
git clone -b main https://github.com/samjuniors/OLYQA.git
cd OLYQA
bash ./setup-olyqa.sh
source ./activate
olyqa setup
olyqa doctor
```

Setup publishes the `olyqa` command in `~/.local/bin`. If your shell can't find `olyqa` in a new terminal, add that folder to your `PATH`.

## First run

1. `olyqa setup` asks for a model provider and its API key, or for the address of a local model server.
2. `olyqa doctor` checks the install and lists anything left to fix. `olyqa doctor --fix` fixes what it can.
3. `cd` into a project and run `olyqa` (or `olyqa --tui`).

## Update

If you made your own branch inside the OLYQA folder, run `git checkout main` there first.

```bash
olyqa update
```

## Uninstall

```bash
olyqa uninstall
```

Your data stays in `~/.olyqa` (Windows: `%LOCALAPPDATA%\olyqa`) until you delete that folder. It holds your settings, sessions and keys.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| `olyqa: command not found` | Open a new terminal, or run `source ./activate` (PowerShell: `.\activate.ps1`) from the OLYQA folder. |
| Setup fails while downloading | Check your network or proxy, then run the setup script again. |
| The model doesn't answer | Run `olyqa doctor`, then `olyqa model` to check the provider, model name and key. |
| Something else | Run `olyqa logs errors` and `olyqa dump`, then [open an issue](https://github.com/samjuniors/OLYQA/issues/new/choose) with the output. Remove any keys or private paths first. |

Known problems and workarounds are listed in [docs/user/KNOWN-ISSUES.md](docs/user/KNOWN-ISSUES.md).
