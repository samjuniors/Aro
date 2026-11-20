# Install Aro

Aro Desktop is under active beta validation. Check [GitHub Releases](https://github.com/samjuniors/Aro/releases) and [release status](README.md#current-release-status) before installing a binary. The first published beta has a package-version discrepancy and must not be treated as a stable, verified installer.

## Requirements for source development

- Windows 11 (primary desktop target), Git, and network access for initial downloads
- PowerShell for the Windows bootstrap script
- A Node.js version compatible with the [root package](package.json) for desktop development
- A model provider or locally configured model for live agent use

Do not run an upstream install script for another product. Do not check API keys, credentials, or personal `.env` files into the repository.

## Windows PowerShell

```powershell
git clone https://github.com/samjuniors/Aro.git
cd Aro
.\setup-aro.ps1
.\activate.ps1
aro setup
aro doctor
aro
```

The setup script manages the repository's development environment. Activation applies only to the current terminal.

## Desktop development

From the repository root after environment setup:

```powershell
npm ci
npm run dev:desktop
```

For a local package smoke check, consult [apps/desktop/BUILDING.md](apps/desktop/BUILDING.md). A development package is not a signed, release-approved installer.

## macOS and Linux agent development

```bash
git clone https://github.com/samjuniors/Aro.git
cd Aro
bash ./setup-aro.sh
source ./activate
aro setup
aro
```

Do not assume desktop installer support on these platforms without native acceptance testing.

## Troubleshooting

Run `aro doctor` and `aro --help` in an activated source environment. For desktop errors, capture the OS version, Aro commit or release, reproduction steps, and redacted logs; then [open an Aro issue](https://github.com/samjuniors/Aro/issues/new/choose). Never post provider tokens or private files.

Aro's current release prerequisites, checks, and rollback policy are documented in [docs/RELEASING.md](docs/RELEASING.md).
