# Claude Code instructions for OLYQA

This file adds OLYQA-specific routing for Claude Code. It does not replace or weaken `AGENTS.md`.

## Always load before work

1. Read the repository root `AGENTS.md` and follow its contribution, testing, security-reporting and project invariants.
2. Before editing Desktop, read `apps/desktop/AGENTS.md`.
3. For security, credentials, cloud gateway, licensing, local execution or Windows distribution work, read:
   - `SECURITY.md`
   - `docs/security/THREAT_MODEL.md`
   - `docs/security/SECRETS_AND_CONFIGURATION.md`
   - `docs/security/SAMJUNIORS_HYBRID_ARCHITECTURE.md`
   - `docs/architecture/0032-cloud-gateway-agent-routing-plan.md`
   - `docs/architecture/0033-windows-provider-key-vault.md`
   - `apps/desktop/BUILDING.md` and relevant desktop release documentation when packaging is involved.

## Current product facts that must not be assumed away

- OLYQA is a public, MIT-licensed, local-first project. Its public client source is not confidential.
- Existing local-first operation and user-owned BYOK workflows must continue to work by default.
- The Samjuniors-operated hybrid commercial mode is an explicit target/optional mode. Do not silently turn the existing product into cloud-only or route user prompts/keys through a company service without the documented opt-in and consent.
- The existing `SECURITY.md` trust model remains authoritative for current local-first operation. Do not rewrite its security boundary merely to match a future architecture diagram.
- The private backend, production secrets and signing private keys must never be added to this public repository or its desktop artifacts.
- Public client packaging, ASAR, minification and obfuscation do not make public source confidential and are not security boundaries.

## Required workflow for the Samjuniors hybrid security initiative

When asked to implement or continue this initiative:

1. Inspect the actual current branch, HEAD, working tree and relevant open PRs before changing files. Do not assume stale chat context is current.
2. Treat `docs/security/SAMJUNIORS_HYBRID_ARCHITECTURE.md` as the approved target specification, not proof of existing implementation.
3. Begin with the evidence-based audit described in §12 and §15 of that document. Map actual code, routes, credential paths, Electron boundaries, local execution, cloud gateway and release workflows. Cite exact paths, tests and commands.
4. Produce `docs/security/COMMERCIAL_SECURITY_AUDIT.md` with verified / partial / missing / not-applicable status, risk ranking, existing PR dependencies and the smallest safe implementation sequence.
5. After the audit, implement confirmed gaps incrementally with regression tests. Preserve existing behavior and follow the repository's contribution rubric. Prefer extending existing code over adding new services or abstractions.
6. Coordinate with open PRs instead of duplicating their work. In particular, inspect PR #198 before changing Windows installer/MSIX packaging or release workflows.
7. Keep security-sensitive implementation details for undisclosed vulnerabilities out of public issues, PRs, commits and reports. Follow `SECURITY.md` and use a private GitHub Security Advisory when required.

## Hard stop / owner approval required

Do not change repository visibility or license; merge/close unrelated PRs; delete or migrate user data; remove local-first/BYOK behavior; create/provision paid infrastructure; purchase certificates; incur cloud/provider charges; submit paid services; deploy production; rotate live credentials; change DNS/billing; or modify production data without explicit owner approval.

When blocked by one of these gates, provide the exact proposed action, rationale, cost/risk and rollback plan, then stop.

## Reporting

For each implementation slice, report:
- branch and base commit;
- files changed and reason;
- tests/commands actually run and results;
- security properties verified versus still unverified;
- CI/PR status and dependencies;
- residual risks and next action.

Never claim a test, audit, signature, isolation boundary, Store certification or deployment succeeded unless there is evidence in the current run.
