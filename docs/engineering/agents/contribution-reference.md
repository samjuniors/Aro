# Contribution reference (moved from root AGENTS.md)

<!-- Moved verbatim from the root AGENTS.md on 2026-12-21 to keep the always-loaded
     instructions small. Each section keeps a short stub with its core rule in the root file. -->

### Before you call it a bug — verify the premise (and when NOT to close)

The most common reason a well-written PR is closed is a **wrong premise** or treating an
**intentional design as a gap**. These patterns tell a reviewer what to scrutinize and tell
the sweeper when a PR is NOT safe to close (when in doubt, leave it open for a human):

- **"Intentional design, not a gap."** Ask whether the isolation IS the design. Profiles are
  independent islands on purpose: a PR adding live config inheritance from the default
  profile was closed because coupling profiles is exactly what the design prevents (`--clone`
  already covers "start from my default"). Read `git log -p -S "<symbol>"` before assuming
  something is unfinished.
- **"The premise doesn't hold against how X actually works."** Trace the real runtime before
  accepting a rationale. Real closes: a rate-limit "re-probe during cooldown" PR (the breaker
  trips only on a *confirmed-empty* bucket, so re-probing hammers a bucket proven empty); a
  usage fix whose new branch **never executes** because an earlier guard already popped the
  state. If you can't point to the exact line where the bug manifests AND show the fix changes
  that line's behavior, the premise is unverified.
- **"The absence was deliberate."** Restoring "missing" `__init__.py` files made a test tree
  importable as a dotted package that shadowed the real plugin and deleted its `register()`
  at import time. The omission was load-bearing.
- **"Overreached / resurrected an approach we moved past."** Scope creep beyond the agreed
  base, or reviving a direction maintainers closed, is rejected even when it works. Offer the
  rest as a focused follow-up.

Throughline: **verify the claim AND the intent against the codebase before writing or merging
a fix.** A reproduction on current `AroMain` plus a line-level account beats a plausible
rationale. When unsure about intent, asking is cheaper than shipping a fix that fights the
design.


### Security reports and fixes — follow `SECURITY.md`

Read `SECURITY.md` before filing an issue or opening a PR with a security angle. It is the
scope authority; these are the rules that matter at submission time:

- **Undisclosed vulnerabilities go private, never public.** If a finding is in scope under
  `SECURITY.md` §3.1 (isolation escape, unauthorized external-surface access, credential
  exfiltration, trust-model documentation violation), report it via
  [GitHub Security Advisories](https://github.com/samjuniors/Aro/security/advisories/new). Do not open a public issue or PR for it, and keep
  reproduction or exploit details out of commit messages, PR bodies, and comments.
- **Out-of-scope hardening is ordinary public work.** §3.2 items — approval-gate, redaction,
  or Skills Guard bypasses; prompt injection without a chained §3.1 outcome; consequences of
  the chosen isolation posture; break-glass settings; third-party skills/plugins — are not
  vulnerabilities. File them as regular issues/PRs; don't route them through the private
  channel or describe them as vulnerabilities.
- **Name the boundary.** A security issue or PR states which §2 trust boundary is crossed,
  with `path/to/file.py:line` references and a reproduction on current `AroMain`.
- **Sweeper:** a public issue or PR that discloses an apparent §3.1 vulnerability is never a
  sweeper close or merge candidate; leave it for a maintainer.


### Dependency Pinning Policy

All dependencies carry upper bounds (litellm compromise #2796/#2810; Mini Shai-Hulud worm,
May 2026). PyPI: `>=floor,<next_major` (`"httpx>=0.28.1,<1"`); pre-1.0: `<0.(minor+2)`
(`>=0.29,<0.32`). Git URLs: 40-char commit SHA. GitHub Actions: SHA + `# vN` comment. CI-only
Python requirements: `==exact`. A bare `>=X.Y.Z` is rejected by CI and reviewers.
After changing `pyproject.toml`, run `hermes pm lock`, re-source `./activate`, and commit
`pyproject.toml` with `uv.lock`. Reference: #2810 (bounds), #9801 (SHA pinning + audit CI).

PM owns Hermes Python dependency changes. Use `pm.sync_venv(['extra'], explicit=True)`
for declared runtime extras, `hermes pm install` for setup/sync, and `hermes pm repair`
for damaged dependencies. Do not mutate Hermes environments with raw pip or uv.
Use `pm.build_environment` for fresh build outputs and `pm.ensure_environment` for
isolated tool environments. Callers receive an interpreter or tool path, not uv.
Nix's declarative uv2nix builds and unrelated user projects remain independently owned.

The `[tool.uv] exclude-newer = "14 days"` quarantine covers **Hermes's own dependencies only**
(every registry package in core's `uv.lock`). Plugin `python_dependencies` follow the plugin's own
policy: when PM generates the plugin workspace (`pm/workspace.py::_core_release_quarantine`) the
global cutoff moves onto each core-locked package, so plugin-only packages are not filtered and a
plugin still cannot drag a core package past the window. Teknium's ruling: "plugins dont have to
abide by our 14 day rule … Only hermes' dependencies themselves have to." We recommend (not require)
plugin authors adopt their own quarantine — the developer guide and `plugin-catalog/README.md` carry
that guidance.
