# Aro release policy

**Release owner:** samjuniors. **Source of truth:** `AroMain`. Publish only after founder approval and native acceptance evidence. Do not republish, rewrite, or delete existing release tags to repair a broken asset.

## Current finding (November 17, 2026)

Aro Desktop `v1.0.0-beta.1` exists as a published GitHub prerelease, but it contains an asset named `Aro-0.0.0-x64-setup.exe` and its update feed is named `latest.yml`. The package version and beta channel behavior must be inspected in the installed app and update client. This prerelease is not established as a stable production build.

The `0.0.0` values in the source manifests are **intentional development placeholders** in the inherited release system. Production packaging must inject the exact release version at build time. Simply editing those placeholders would risk breaking the existing lockfile and release contracts.

## Release checklist

1. Create a reviewed release-preparation branch from `AroMain`, confirm a clean tree, and complete a software bill of materials / dependency and license review.
2. Confirm the correct Aro product identity in the Windows executable, installer name, Add/Remove Programs entry, About panel, and update metadata. No unrelated upstream project may appear in user-facing paths or links.
3. Build using the repository's controlled native builder, not an ad hoc `npm run dist` publish. Validate build provenance and that packaged version matches the proposed tag exactly.
4. Run Windows clean install, first run, onboarding, provider configuration, agent execution, browser/tool permissions, update, rollback, and uninstall tests. Exercise a non-production profile and disposable credentials.
5. Verify the specific installer SHA-256, signature/publisher, version, package contents, and update-channel isolation. A prerelease must not overwrite a stable feed.
6. Run security, dependency, typecheck, unit, desktop UI, installer, and updater regression checks appropriate to the changes. Record links to CI and native evidence.
7. Prepare accurate release notes, known issues, support links, and rollback instructions. Review third-party license and attribution obligations.
8. Obtain explicit founder go/no-go before publishing a GitHub Release or its assets. A separately approved mirror source tag may exist before the build; it is not a binary release. Do not replace a published tag or its assets. Re-check names, digests, and update metadata after upload.

## Automated asset-name guard

Use the standard-library guard before publication, supplying every installer artifact name:

```powershell
python scripts/ci/aro_release_readiness.py release --tag v1.0.0-beta.2 --asset Aro-1.0.0-beta.2-x64-setup.exe
```

The published-release check also accepts `--event path/to/github-release-event.json` to validate an actual release payload. The guard intentionally rejects installers with `0.0.0`, mismatched versions, or upstream branding. This is a **necessary but not sufficient** release gate: it cannot authenticate code signatures or prove functional acceptance.

## Repairing the first beta

Do not silently replace the `v1.0.0-beta.1` tag or its original asset. Fix the version/packager path, test the updated native package, and publish a new prerelease version only after all gates pass. Clearly note that the earlier beta is superseded and was not considered production-ready.

The tagged beta.1 POSIX source installer calls `hermes_cli/source_completion.py`,
but the tag contains the module only under `aro_cli/`. The Linux and macOS
beta.1 source rehearsals stop during installation, before testing the update.
Passing current-source updates do not cover this path. Document and verify a
supported recovery or migration that preserves user profiles before shipping a
successor; do not patch the historical tag to make the rehearsal pass.

## Upstream dependency policy

Aro may selectively reuse backend improvements from upstream, subject to license review and Aro-specific tests. Internal `hermes_*` modules, CLI adapters, and historical package identities remain until call-site and persistence migration tests prove safe removal. Aro UI, branding, support, and release communication are independently owned.

## Windows `v1.0.0-beta.2` candidate procedure

The beta line is **not** a stable release. Native prerelease packaging must use the exact version in the tag **and** a distinct beta update channel and user data identity.

First have the release owner preview and approve the exported source, then
publish the reviewed snapshot and matching Git tag to the public mirror. This
is distinct from publishing installer assets.
On Windows, check out that exact mirror tag in a clean clone, install the locked
workspace dependencies, and use the repository-managed Node/npm toolchain
(see `pm/lock.json`):

```powershell
node scripts/ci/aro_beta_release_pack.mjs --tag v1.0.0-beta.2 --dry-run
node --test scripts/ci/aro_beta_release_contract.test.mjs scripts/ci/aro_beta_release_pack.test.mjs
node scripts/ci/aro_beta_release_pack.mjs --tag v1.0.0-beta.2 --build
```

The controlled builder sets `HERMES_PAYLOAD_TAG` to the beta tag and passes an explicit `extraMetadata.version` override, without changing the source manifest's `0.0.0` development placeholder. It writes an isolated candidate directory under `apps/desktop/build/`. The beta identity uses a dedicated application ID, `AroBeta` data folder and `beta` feed, not the stable `latest` feed.

`--dry-run` prints the commands without contacting the mirror. `--build`
requires the public mirror to advertise the exact source tag at the checked-out
commit, then packages with publishing disabled. It checks that the packaged
install stamp points to that commit, so first run can fetch it.

The builder rejects a missing or empty blockmap, a feed whose installer path,
version, size, or digest disagrees with the file, stable `latest*.yml` feeds,
an updater pointing away from the public beta feed, and an invalid Windows
Authenticode signature. These are packaging checks, not native acceptance.
Verify the signing publisher and test clean install, first run, provider
configuration, agent execution, update, rollback, uninstall, and credential
separation on a disposable Windows machine.

**Do not create the GitHub Release or move the tagged mirror revision before
these checks and CI pass.** Never reissue `v1.0.0-beta.1` with replaced bytes.
After acceptance and owner approval, publish the prerelease against the existing
mirror tag with the versioned installer, blockmap, matching beta feed, checksum,
known issues, and upgrade instructions.

Require green hosted CI on the exact `AroMain` commit used to export the
snapshot. Record that commit and the public mirror tag's commit separately;
they differ because the mirror has its own history and omits internal files.
Also require native acceptance of the signed installer built from the tagged
mirror snapshot. Local tests do not replace either gate.

## Public mirror (from beta.2)

End users install from the public mirror `samjuniors/aro-public`, not this
development repository. Publish it with `scripts/release/publish-public-mirror.sh`
(one snapshot commit per release, noreply author; see the script header).
Run it first without `--push` to inspect the snapshot locally. The required
`ARO_MIRROR_DENY` text scan must complete without matches; a scanner error
blocks publication. Review the exported paths and binaries separately.

**Build release artifacts from a clone of the mirror at the release tag, not from this repo.** Desktop builds
stamp the source commit and the first-run installer pins it (`-Commit`). Commits in this repo do not exist in the
mirror, so a desktop built here would fail its first-run install.

CLI and TUI (`aro`, `aro --tui`) install directly from the mirror:

```powershell
irm https://raw.githubusercontent.com/samjuniors/aro-public/main/scripts/install.ps1 | iex
```
```bash
curl -fsSL https://raw.githubusercontent.com/samjuniors/aro-public/main/scripts/install.sh | bash
```
