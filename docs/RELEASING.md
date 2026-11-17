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
8. Obtain explicit founder go/no-go. Only then publish the immutable tag and corresponding GitHub Release assets; re-check release names, digests, and update metadata after upload.

## Automated asset-name guard

Use the standard-library guard before publication, supplying every installer artifact name:

```powershell
python scripts/ci/aro_release_readiness.py release --tag v1.0.0-beta.2 --asset Aro-1.0.0-beta.2-x64-setup.exe
```

The published-release check also accepts `--event path/to/github-release-event.json` to validate an actual release payload. The guard intentionally rejects installers with `0.0.0`, mismatched versions, or upstream branding. This is a **necessary but not sufficient** release gate: it cannot authenticate code signatures or prove functional acceptance.

## Repairing the first beta

Do not silently replace the `v1.0.0-beta.1` tag or its original asset. Fix the version/packager path, test the updated native package, and publish a new prerelease version only after all gates pass. Clearly note that the earlier beta is superseded and was not considered production-ready.

## Upstream dependency policy

Aro may selectively reuse backend improvements from upstream, subject to license review and Aro-specific tests. Internal `hermes_*` modules, CLI adapters, and historical package identities remain until call-site and persistence migration tests prove safe removal. Aro UI, branding, support, and release communication are independently owned.
