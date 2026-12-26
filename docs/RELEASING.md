# OLYQA release procedure

**Release owner:** samjuniors. **Source of truth:** `OLYQA`. Publish only after founder approval and native acceptance evidence. Do not republish, rewrite, or delete existing release tags to repair a broken asset.

## Supported platforms

OLYQA uses free tooling only: there is no paid Apple developer account and no Windows code-signing certificate.

- **Command line and terminal UI:** Windows, macOS and Linux, installed from source with `install.ps1` / `install.sh`.
- **Desktop app:** Windows, as an unsigned installer built with `scripts/ci/aro_beta_release_pack.mjs --allow-unsigned`; Linux, as an unsigned preview AppImage that `.github/workflows/linux-desktop-preview.yml` builds, launch-checks and attaches when a release is published. If that run fails, start the workflow by hand with the tag to build and attach it. macOS desktop builds work from source but are not released.
- **Web and mobile:** planned for later. The web dashboard code stays in the repository but is not released.

The inherited CI release pipelines (`stable-release.yml`, `canary-release.yml`, `stable-release-publication.yml`, `desktop-bundled-release.yml`, `bootstrap-installer-build.yml`) are not used. They need Apple signing, Microsoft Store and R2 storage secrets that OLYQA does not have, and they only run when started by hand. Their code is kept for later rather than deleted.

## Release requirements

Before creating a release:

1. Prepare the release from the `OLYQA` release branch and confirm the working tree is clean.
2. Review the user-visible changes and update `CHANGELOG.md`. Do not include internal engineering notes or unpublished work.
3. Run the required CI checks on the exact commit intended for release.
4. Create and push an annotated version tag for the approved commit; the controlled builder verifies the remote tag before packaging.
5. Set `__release_date__` in `aro_cli/__init__.py` to the release date, which `olyqa --version` prints, before tagging.
6. Build platform artifacts using the repository's controlled build process. For Windows desktop, run the **Windows Desktop Installer** workflow with the tag, which builds the candidate and checks that it installs, opens and uninstalls, or use `scripts/ci/aro_beta_release_pack.mjs`; despite its historical filename, it supports stable `vX.Y.Z` tags as well as beta tags.
7. Verify installer identity, version, signature status, SHA-256, update metadata, and blockmap.
8. Perform native install, first-run, upgrade, rollback, and uninstall acceptance on supported release platforms. Record any limitations in the release notes.
9. Obtain release-owner approval before publishing assets.

## Windows stable release

1. Create a reviewed release-preparation branch from `OLYQA`, confirm a clean tree, and complete a software bill of materials / dependency and license review.
2. Confirm the correct OLYQA product identity in the Windows executable, installer name, Add/Remove Programs entry, About panel, and update metadata. No unrelated upstream project may appear in user-facing paths or links.
3. Build using the repository's controlled native builder, not an ad hoc `npm run dist` publish. Validate build provenance and that packaged version matches the proposed tag exactly.
4. Run Windows clean install, first run, onboarding, provider configuration, agent execution, browser/tool permissions, update, rollback, and uninstall tests. Exercise a non-production profile and disposable credentials.
5. Verify the specific installer SHA-256, signature/publisher, version, package contents, and update-channel isolation. A prerelease must not overwrite a stable feed.
6. Run security, dependency, typecheck, unit, desktop UI, installer, and updater regression checks appropriate to the changes. Record links to CI and native evidence.
7. Prepare accurate release notes, known issues, support links, and rollback instructions. Review third-party license and attribution obligations.
8. Obtain explicit founder go/no-go before publishing a GitHub Release or its assets. A separately approved source tag may exist before the build; it is not a binary release. Do not replace a published tag or its assets. Re-check names, digests, and update metadata after upload.

## Automated asset-name guard

Use the standard-library guard before publication, supplying every installer artifact name:

```powershell
python scripts/ci/aro_release_readiness.py release --tag v1.0.0-beta.2 --asset Aro-1.0.0-beta.2-x64-setup.exe
```

The published-release check also accepts `--event path/to/github-release-event.json` to validate an actual release payload. The guard intentionally rejects installers with `0.0.0`, mismatched versions, or upstream branding. This is a **necessary but not sufficient** release gate: it cannot authenticate code signatures or prove functional acceptance.

After uploading assets to an already-published release, rerun the hosted asset audit against that release tag:

```powershell
gh workflow run aro-release-readiness.yml --ref OLYQA -f tag=v1.0.0
gh run watch
```

The dispatch fetches the release's actual GitHub asset list; it does not build or upload binaries. `gh release create --generate-notes` creates release metadata only and must not be treated as a desktop build or asset publication step.

## Repairing the first beta

Do not silently replace the `v1.0.0-beta.1` tag or its original asset. Fix the version/packager path, test the updated native package, and publish a new prerelease version only after all gates pass. Clearly note that the earlier beta is superseded and was not considered production-ready.

The tagged beta.1 POSIX source installer calls `hermes_cli/source_completion.py`,
but the tag contains the module only under `aro_cli/`. The Linux and macOS
beta.1 source rehearsals stop during installation, before testing the update.
Passing current-source updates do not cover this path. Document and verify a
supported recovery or migration that preserves user profiles before shipping a
successor; do not patch the historical tag to make the rehearsal pass.

## Upstream dependency policy

OLYQA may selectively reuse backend improvements from upstream, subject to license review and OLYQA-specific tests. Internal `hermes_*` modules, CLI adapters, and historical package identities remain until call-site and persistence migration tests prove safe removal. OLYQA UI, branding, support, and release communication are independently owned.

## Windows `v1.0.0-beta.2` candidate procedure

The beta line is **not** a stable release. Native prerelease packaging must use the exact version in the tag **and** a distinct beta update channel and user data identity.

First have the release owner approve the release commit, then push its Git
tag to `samjuniors/OLYQA`. This is distinct from publishing installer assets.
On Windows, check out that exact tag in a clean clone, install the locked
workspace dependencies, and use the repository-managed Node/npm toolchain
(see `pm/lock.json`):

```powershell
node scripts/ci/aro_beta_release_pack.mjs --tag v1.0.0-beta.2 --dry-run
node --test scripts/ci/aro_beta_release_contract.test.mjs scripts/ci/aro_beta_release_pack.test.mjs
node scripts/ci/aro_beta_release_pack.mjs --tag vX.Y.Z --build
python scripts/ci/aro_release_readiness.py release --tag vX.Y.Z --asset OLYQA-X.Y.Z-x64-setup.exe
```

Use `--allow-unsigned` only when an unsigned installer is explicitly approved. If used, state clearly in the release notes that the installer is unsigned and that Windows SmartScreen may display a warning.

The controlled builder validates the installer version, package identity, update feed, installer digest, file size, and blockmap. These checks do not replace native installation and upgrade testing.

`--dry-run` prints the commands without contacting GitHub. `--build`
requires `samjuniors/OLYQA` to advertise the exact source tag at the checked-out
commit, then packages with publishing disabled. It checks that the packaged
install stamp points to that commit, so first run can fetch it.

After CI, native acceptance, and approval pass:

1. Create the GitHub Release for that tag and attach the versioned installer, matching blockmap, update feed, and SHA-256 checksum file.
2. Verify the uploaded assets and compare the downloaded installer checksum with the locally built artifact.
3. Confirm release notes link to the changelog, installation guide, support channel, and security reporting instructions.

Do not replace an existing release tag or silently overwrite published installer assets. Publish a new patch version to correct a release.

## Release asset audit

The same controlled builder packages a stable tag. A stable tag (`v1.0.0`) builds the regular
OLYQA identity: app id `com.samjuniors.aro`, the existing `Aro` data folder, and the stable
`latest.yml` feed, so a stable install updates in place. It targets NSIS only, because the MSIX
release manifest needs the out-of-store signing identity (`ARO_STABLE_NSIS_ONLY`).

```powershell
node scripts/ci/aro_beta_release_pack.mjs --tag v1.0.0 --dry-run
node --test scripts/ci/aro_beta_release_contract.test.mjs scripts/ci/aro_beta_release_pack.test.mjs
node scripts/ci/aro_beta_release_pack.mjs --tag v1.0.0 --build --allow-unsigned
python scripts/ci/aro_release_readiness.py release --tag v1.0.0 --asset OLYQA-1.0.0-x64-setup.exe
```

The candidate lands in `apps/desktop/build/release-1.0.0/`. The builder rejects a missing
`latest.yml`, any `beta*.yml` or `canary*.yml` next to it, a feed or embedded version that is not
`1.0.0`, an embedded package name other than `Aro`, and an updater channel other than `latest`.
Drop `--allow-unsigned` once a code-signing certificate is configured. Every gate above still
applies: green CI on the tagged commit, native acceptance on Windows, and the owner's go-ahead
before the GitHub Release is published.

## Release branch (from beta.2)

`samjuniors/OLYQA` is public, and users install from it directly. There is no separate mirror.

The repository history was replaced on 23 December 2026, and the `AroMain` branch is gone. The
withdrawn 1.0.0 desktop installer looks for its original commit on that branch, so it can no longer
complete a new installation. Do not republish it; ship a new version. Installs that already finished
setup keep updating from `main`. Pull requests from the old history must be recreated on `OLYQA`.

`OLYQA` is the development branch. `main` is the **release branch**: the installers, `olyqa update`,
the model catalog and the desktop first-run installer all read `main`. Moving `main` is what
ships code to users, so move it only to a commit that has passed the gates above, at the same time
as you push the release tag:

```bash
git push origin <release-commit>:refs/tags/vX.Y.Z-beta.N
git push origin <release-commit>:main
```

Never move `main` backward to repair a release; ship a new version instead. The push must be a
fast-forward: never squash `OLYQA` into `main`, because that makes the two branches diverge.

### Branch protection

Configure `OLYQA` to require pull requests, the **All required checks pass** job from **CI**, and
code-owner review, and block force pushes and deletion on both `OLYQA` and `main`.
[`.github/CODEOWNERS`](../.github/CODEOWNERS) does not enforce reviews by itself. Make sure an
eligible reviewer can approve owner-authored changes before requiring code-owner review.

CLI and TUI (`olyqa`, `olyqa --tui`) then install with:

```powershell
irm https://raw.githubusercontent.com/samjuniors/OLYQA/main/scripts/install.ps1 | iex
```

```bash
curl -fsSL https://raw.githubusercontent.com/samjuniors/OLYQA/main/scripts/install.sh | bash
```
