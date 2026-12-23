---
sidebar_position: 2.5
title: "Platform Support"
description: "Which operating systems, distribution methods, and features OLYQA supports."
---

# Platform Support

OLYQA maintains support for many platforms and distribution methods, but we can't support every possible install method.

---

## Supported

OLYQA releases use free tooling only, so nothing is signed with a paid Apple or Windows certificate yet.

| App | Windows 10 / 11 (x86_64, arm64) | macOS | Linux / [WSL2](../user-guide/windows-wsl-quickstart.md) (x86_64, arm64) |
| --- | --- | --- | --- |
| Command line and terminal UI (`olyqa`, `olyqa --tui`) | [`install.ps1`](./installation.md) | [`install.sh`](./installation.md) (Apple Silicon arm64 and Intel x86_64) | [`install.sh`](./installation.md) |
| Desktop app | [Installer](https://github.com/samjuniors/OLYQA/releases), not code-signed yet | Not released | Preview: unsigned AppImage attached to releases |

Optional dependencies on Windows have [architecture limits](../user-guide/windows-native.md). On Linux we test on the latest Ubuntu and WSL2; a distro with glibc and systemd that follows the Filesystem Hierarchy Standard will likely work.

## Planned

- A web app.
- Mobile apps.

## Best effort

These still exist in the code but are not released or tested for OLYQA. PRs that fix them are welcome.

| Platform | Notes |
| --- | --- |
| [Docker](../user-guide/docker.md) | Docker installs do not support `olyqa update`; run a new image instead. |
| [Nix](./nix-setup.md) (macOS, Linux, NixOS) | Nix owns runtime installation and updates. |
| Desktop app built from source on macOS | `olyqa desktop` builds and opens it from a source install. Not released. |
| Android / [Termux](./termux.md) (aarch64) | Inherited prerelease path, not an OLYQA mobile app. |

## Unsupported

These platforms and distribution methods are **not** supported.
We suggest that you migrate to a supported distribution method or platform.
They may be broken right now, they may break more in the future.
PRs to fix them will _not_ be accepted, and any code that keeps compatibility with them may be removed at any point.

- Android / Termux on non-aarch64 devices (aarch64 is [supported](./termux.md) via our APT package)
- installs via the AUR (we might upstream patches if it helps out &lt;3)
- 32-bit x86 macOS. Intel x86_64 has native bundle build and package-update acceptance lanes; this does not change the Tier 1 priority for Apple Silicon.
- installs via `pypi` (e.g. `uv tool install hermes-agent`, `pip install hermes-agent`, etc.)
- installs via `brew` (`brew install hermes-agent`)

If you are using an unsupported distribution method, please read the [the installation guide](./installation.md) to learn how to switch to a supported one.
