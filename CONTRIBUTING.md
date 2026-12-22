# Contributing to OLYQA

OLYQA is an independently maintained AI agent and desktop workspace. Thanks for helping improve its reliability, design, documentation, and extensibility.

## Before starting

Search [issues](https://github.com/samjuniors/OLYQA/issues) and [pull requests](https://github.com/samjuniors/OLYQA/pulls) for prior work. Review the [OLYQA roadmap](.agent/aro-program/MASTER-ROADMAP.md) and the applicable `AGENTS.md` guidance before changing a component.

Priorities are correctness, security, accessibility, Windows desktop experience, and maintainability. Prefer small focused improvements to wholesale merges or duplicate frameworks. Retained upstream contracts must be traced before renaming or deletion.

## Development

```powershell
git clone https://github.com/samjuniors/OLYQA.git
cd OLYQA
.\setup-olyqa.ps1
.\activate.ps1
npm ci
```

Use `npm run dev:desktop` for the desktop UI, and `olyqa --help` for the CLI. Refer to [INSTALL.md](INSTALL.md) and [Desktop build notes](apps/desktop/BUILDING.md) for setup-specific requirements.

Create a branch from `OLYQA` (not the legacy `main` branch). Write focused tests for behavior changes and run applicable local checks. Add screenshots for UI changes and native installer evidence for release-related changes.

## Pull requests

Include the user problem, affected modules, changes, reproducible verification, limitations, and rollback strategy. Separate backend compatibility migrations from branding/documentation cleanup. Keep all PRs directed at `OLYQA`.

Configure `OLYQA` to require pull requests, the **All required checks pass**
job from **CI**, and code-owner review, and to block force pushes and deletion.
[`.github/CODEOWNERS`](.github/CODEOWNERS) does not enforce reviews by itself.
Make sure an eligible reviewer can approve owner-authored changes before
requiring code-owner review.

- Do not commit credentials, environment files, compiled application artifacts, local state, or downloaded dependencies.
- Do not claim feature or release readiness without validation.
- Preserve copyright, attribution, and third-party license notices.
- Report security bugs privately through [OLYQA Security Advisories](https://github.com/samjuniors/OLYQA/security/advisories/new), never public issues.
- Do not publish prereleases, move tags, or update release feeds through routine PRs. Follow [release gates](docs/RELEASING.md).

## Issues and support

Use [OLYQA's issue forms](https://github.com/samjuniors/OLYQA/issues/new/choose) for bugs, installation help, and feature ideas. Do not upload debug bundles until you have reviewed and removed any secrets and personal data.

OLYQA acknowledges its open-source origins in [LICENSE](LICENSE) and [NOTICE](NOTICE).
