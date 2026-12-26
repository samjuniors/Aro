# Samjuniors commercial hybrid security architecture

- **Status:** Approved target architecture; implementation not yet certified.
- **Scope:** OLYQA's optional Samjuniors-operated commercial service mode and Windows desktop distribution.
- **Decision date:** 2026-12-26.
- **Related work:** [OLYQA threat model](THREAT_MODEL.md), [secrets and configuration](SECRETS_AND_CONFIGURATION.md), [ADR-0032 cloud gateway routing](../architecture/0032-cloud-gateway-agent-routing-plan.md), [ADR-0033 Windows provider-key vault](../architecture/0033-windows-provider-key-vault.md), [PR #198 standalone Windows installer/MSIX](https://github.com/samjuniors/OLYQA/pull/198).

> This is a target architecture and an implementation brief, not evidence that the target system exists. Every implementation claim must be verified against the current code and tests.

## 1. Decisions

| Area | Decision |
|---|---|
| Execution | Hybrid: private cloud services for company-controlled operations; local execution for explicitly approved machine capabilities |
| Distribution | Microsoft Store and official Samjuniors website |
| Backend ownership | Samjuniors-controlled private infrastructure |
| Desktop | Electron + existing React/TypeScript application |
| Client trust | Customer-controlled and potentially inspectable; never an authority for permissions, billing, licensing or secrets |
| Local authority | The local OS user and a narrow local permission broker |
| Cloud authority | Server-side identity, authorization, entitlements, quotas and proprietary service logic |
| Rollout | Incremental, evidence-led, backwards-compatible; no forced cloud migration |

## 2. Critical repository and product reality

OLYQA is currently a public, MIT-licensed, local-first project. Its source code is public by design. Therefore:

1. Do not claim that this repository's client source is confidential or can be hidden from users.
2. Do not attempt to conceal public source through obfuscation or packaging.
3. Do not change repository visibility, license, ownership, or public product positioning as part of this work.
4. Do not put proprietary Samjuniors backend implementation, production secrets, signing keys, private customer data, or internal infrastructure credentials in this repository.
5. If proprietary server implementation is required, it belongs in a separate private repository and separately controlled deployment pipeline. This PR defines the boundary; it does not create or provision that backend.
6. Keep OLYQA's existing local-first and user-owned BYOK workflows working. The Samjuniors-operated commercial service is an explicit, separately authorized mode, not a silent replacement for local execution or user-owned provider keys.

The existing `SECURITY.md` trust model remains authoritative for the current local-first agent. This document extends the architecture for an optional company-operated service; it does not silently redefine the existing security boundary or claim that in-process controls contain an adversarial agent.

## 3. Trust zones and responsibilities

### 3.1 Customer-controlled Windows device

- Electron main process owns native lifecycle and the narrow privileged bridge.
- React renderer is untrusted presentation code and receives no Node.js or unrestricted filesystem access.
- The Python/agent runtime and local tools run with the customer's OS-user privileges unless a separately reviewed OS sandbox is actually configured.
- A local permission broker validates every local capability request.
- Local file, terminal, browser, process and computer-control actions are scoped and approved according to risk.
- Local credentials are stored using existing protected storage facilities where supported; no plaintext fallback is introduced when encryption is unavailable.
- The client may cache non-authoritative UI state and short-lived session material only as documented.

### 3.2 Samjuniors-controlled cloud

The cloud is the authority for operations it owns:

- Authentication/session validation.
- Account, tenant and device enrollment/revocation.
- Subscription, license, entitlement and quota decisions.
- Company-operated agent orchestration and proprietary business rules.
- Company-owned provider credentials and provider adapters.
- Server-side authorization, abuse controls, audit and operational policy.
- Release metadata only where the cloud is explicitly the update authority.

Cloud services must not assume that a desktop assertion, client-side license result, device fingerprint, local timestamp, or renderer state is trustworthy.

### 3.3 Explicit local/cloud boundary

- A cloud task may request a local capability but cannot silently grant it.
- The local broker independently validates task origin, account/session binding, capability, resource scope, expiry, replay protection and user approval.
- Cloud-side revocation prevents future cloud operations; local in-flight operations must have bounded lifetimes and a local cancellation path.
- Do not expose a general remote shell or unrestricted file API.
- Do not turn the cloud gateway into an open relay for arbitrary customer-supplied provider keys.
- Preserve current BYOK semantics unless a separately designed and documented opt-in flow changes them.

## 4. Required architecture layers

1. **Desktop shell:** existing Electron main/preload/renderer separation; secure defaults; typed, minimal IPC.
2. **Local capability broker:** explicit capability registry, per-resource scope, approval policy, expiry, cancellation and audit.
3. **Cloud API edge:** authenticated API, schema validation, authorization, tenant isolation, quotas, rate limits and abuse detection.
4. **Commercial control plane:** identity, account/device lifecycle, entitlements, billing integration (if/when approved), policy and audit.
5. **Private service plane:** proprietary orchestration and provider adapters in private infrastructure/repository.
6. **Data plane:** least-privilege database identities, encryption, retention controls, backups and tested restore.
7. **Release plane:** isolated builds, artifact provenance, controlled signing, separate Store and direct-download update authorities.

Do not create microservices merely to match this diagram. First map existing services (including `services/aro-gateway`) and extend existing boundaries where appropriate. Prefer a modular service until measured scaling or isolation requirements justify splitting it.

## 5. Repository boundaries

### Public OLYQA repository

May contain:
- Desktop client and local agent code that is intentionally open source.
- Public API schemas and non-sensitive protocol documentation.
- Public-safe threat models, security policies and build/release workflows.
- Empty configuration templates and public client identifiers that are safe by their provider's rules.

Must not contain:
- Provider master keys, Cloudflare/API admin tokens, Firebase Admin credentials, database credentials, signing private keys, production .env files, customer secrets or private backend source.
- Internal-only operational runbooks containing access paths, credentials or exploitable unpublished details.
- Build artifacts that accidentally embed secrets or private source maps.

### Private backend repository (future/if required)

Must own:
- Proprietary service implementation and business logic.
- Production deployment definitions that expose sensitive topology.
- Server-only provider adapters and credential access.
- Private operational runbooks and access policy.
- Database migrations and privileged service configuration.

Use separate repository permissions, environments and CI identities. The public desktop repository may consume only a documented, versioned API contract. Do not add a private repository dependency to public build workflows.

### Infrastructure and release repositories

Keep production infrastructure state and deployment permissions separate from desktop source. Use least-privilege CI identities, protected environments and auditable human approval. Do not commit secrets or signing material.

## 6. Authentication, authorization and API boundaries

Use the existing identity and gateway implementation as the starting point. Do not introduce a second identity provider or duplicate token system without a demonstrated gap.

### Required properties

- Use OIDC-compatible authorization-code flows with PKCE for desktop sign-in where applicable.
- Validate issuer, audience, signature/algorithm, expiry, not-before and subject server-side.
- Keep refresh tokens and other durable session credentials out of renderer JavaScript; use Electron main and OS-protected storage.
- Use short-lived access credentials, rotation/reuse detection where supported, logout and server-side revocation.
- Derive account/tenant identity from verified credentials, never from caller-supplied user IDs.
- Authorize every sensitive route and object on the server.
- Enforce quotas and licensing server-side; client checks are UX only.
- Validate request schemas, size limits, content types and operation-specific constraints.
- Apply per-account and global rate limits, replay protection and idempotency for writes.
- Do not blindly retry uncertain billable POST requests.
- Redact tokens, provider keys, personal data and prompt content from logs unless explicitly required and approved.
- Use TLS for network traffic and managed encryption/key services for server-side secrets and data.

### API domain boundaries

These are logical domains, not a mandate to add every route immediately. Reuse existing route names and contracts when equivalent endpoints already exist.

| Domain | Responsibility | Authority |
|---|---|---|
| Auth/session | Sign-in, refresh, logout | Identity provider + server |
| Devices | Enroll, list, revoke | Server |
| Account/entitlements | Plan, feature access, limits | Server |
| Agent tasks | Submit and observe cloud work | Server |
| Local execution requests | Request a scoped local capability | Server request + local broker decision |
| Approvals | Record user decisions | Local broker for local actions; server for cloud actions |
| Providers | Connection status and permitted routing | Server policy; user-owned keys remain user-owned |
| Usage | Usage and quota display | Server |
| Updates | Channel metadata and release status | Channel-specific release authority |
| Audit | Security and administrative events | Server; local events remain local unless opt-in policy permits upload |

Do not expose an endpoint that returns secrets or arbitrary configuration. Keep health/readiness endpoints non-sensitive.

## 7. Local execution policy

All local capabilities are deny-by-default and explicitly registered.

| Capability | Minimum policy |
|---|---|
| Read files | User-selected or pre-authorized roots; canonical path checks; reject traversal and unauthorized links |
| Write files | Scoped roots; preview/diff where practical; explicit approval based on risk |
| Delete | Separate explicit confirmation; no broad recursive deletion by default |
| Terminal | Command/cwd/argument policy; no admin elevation by default; approval for destructive or externally visible actions |
| Browser | Restrict privileged bridge; validate navigation/origins; isolate untrusted content |
| Computer control | Explicit user authorization and visible active state |
| Network | Restrict destinations where the capability permits; do not claim process-wide egress containment without OS enforcement |
| Background work | Visible status, bounded duration, cancellation and revocation |
| Credentials | Never return secrets to renderer or model context unless a separately reviewed feature explicitly requires it |

An approval must be bound to the actual operation: capability, arguments, working directory/resource scope, relevant content hash where applicable, expiry and one-time nonce. A generic approval must not silently authorize unrelated future commands.

Run local workers as the standard user. Do not claim that a Python child process, allowlist, prompt instruction or in-process filter is a security sandbox. If stronger isolation is required, select and test a real OS/container sandbox for the supported platform.

## 8. Desktop hardening requirements

Audit the current implementation before changing it. Preserve existing protections and tests.

- `nodeIntegration: false` for untrusted renderer content.
- `contextIsolation: true`.
- `sandbox: true` where compatible with the current preload/runtime design.
- Narrow, typed preload APIs; no generic IPC passthrough.
- Validate IPC sender frame/origin and every argument.
- Restrict navigation, window creation, permissions and external protocols.
- Restrictive Content Security Policy; no unsafe remote code execution.
- Keep secrets in Electron main or OS-protected storage, never renderer localStorage.
- Review Electron fuses and production DevTools policy; do not treat hiding DevTools as a security boundary.
- Package/minify/obfuscate only as defense-in-depth. ASAR is packaging, not encryption; public source remains public.
- Keep Electron and native dependencies supported and patched.
- Test packaged builds, not only development mode.

## 9. Licensing, device controls and offline behavior

- Server is authoritative for plan, entitlement, usage and revocation.
- Use signed, short-lived entitlement assertions only where offline UX requires them.
- Verify signatures with a pinned/rotatable public-key set; private signing keys never ship.
- Offline leases are bounded and cannot authorize cloud operations while offline.
- Device binding is a risk signal and account-management feature, not proof of genuine hardware or a substitute for authentication.
- Support account logout, device revocation, session revocation and incident-driven invalidation.
- Do not add invasive fingerprinting or collect device identifiers without a documented privacy purpose and user-facing disclosure.

## 10. Windows distribution

Support two separately controlled channels:

### Microsoft Store
- Build and validate the MSIX package.
- Store submission/certification and Store package signing are handled through Partner Center.
- Store updates remain owned by the Store channel.
- Do not assume a Store package can be copied to the website with identical trust/update behavior.

### Official website
- Use a Samjuniors-controlled publisher signing identity for installer and update artifacts.
- Keep signing private keys in protected signing infrastructure, not GitHub files or ordinary CI variables.
- Verify publisher identity, signed update metadata, artifact digest and version policy before installation.
- Use an update authority and channel identity separate from Store-managed updates.
- Document recovery/revocation if the signing identity is compromised.

PR #198 already addresses standalone offline Windows packaging and Store MSIX. Inspect and coordinate with it; do not create a competing installer/MSIX implementation. Direct-download signing and update policy are follow-up gaps only if not already implemented elsewhere. Do not purchase certificates, subscriptions, cloud services or submit a paid service without explicit owner approval.

## 11. Secrets, data and operations

- Server secrets live in a managed secret store or protected CI environment, never in the public repository, app bundle, logs or crash reports.
- User-owned provider credentials remain user-owned and use the existing protected local storage path; preserve the current vault migration and no-plaintext-fallback invariants.
- Use separate development, staging and production credentials/accounts.
- Database access is least-privilege and service-specific.
- Encrypt sensitive data at rest and in transit.
- Define retention/deletion rules and minimize telemetry.
- Backups are encrypted, access-restricted and restore-tested.
- Record security-relevant administrative and authorization events without logging secrets.
- Define incident response for account compromise, leaked credentials, malicious releases, signing-key compromise and data exposure.

## 12. Implementation sequence for Claude Code

### Phase 0 — Evidence-based audit (first; no behavior changes)
1. Record current branch, HEAD, working tree and relevant open PRs.
2. Read root `AGENTS.md`, `apps/desktop/AGENTS.md`, `SECURITY.md`, `docs/security/THREAT_MODEL.md`, `docs/security/SECRETS_AND_CONFIGURATION.md`, ADR-0032, ADR-0033, desktop build/release docs and PR #198.
3. Map actual Electron main/preload/renderer boundaries, local runtime, gateway, auth, provider-key storage, licensing/usage, update channels and CI workflows.
4. Build an evidence matrix: requirement, existing implementation, exact code/test references, status (verified/partial/missing/not applicable), risk and recommended smallest change.
5. Distinguish implemented behavior from proposed or unverified docs. Do not infer security from names or comments.
6. Identify conflicts between current local-first/BYOK behavior and the future commercial service mode. Preserve existing behavior by default.
7. Deliver the audit report and prioritized implementation plan before broad refactoring.

### Phase 1 — Close verified high-risk client gaps
Implement only confirmed gaps in Electron security, IPC, credential storage, local execution boundaries and artifact secret scanning. Add regression tests for each change. Preserve backwards compatibility and existing security invariants.

### Phase 2 — Cloud/API hardening
Audit existing `services/aro-gateway` and its current Cloudflare/Firebase model. Close confirmed authentication, authorization, quota, abuse, origin and secret-handling gaps. Do not build a second gateway or identity system if the existing one can be hardened.

### Phase 3 — Commercial control-plane separation
Only if product requirements and current code demonstrate the need, define the private backend repository and stable public API contract. Keep proprietary server implementation out of this public repository. Any new cloud resource or paid service requires explicit owner approval.

### Phase 4 — Local capability broker
Incrementally formalize local tool permissions, scoped approvals, cancellation and audit. Do not break existing local-first CLI/desktop capabilities. Strong isolation claims require real OS-level enforcement and platform E2E tests.

### Phase 5 — Distribution hardening
Coordinate with PR #198. Validate Store MSIX and website direct installer as distinct channels. Implement direct signing/update verification only after inspecting current build pipeline and confirming signing identity availability. No certificate purchase or Store submission without approval.

### Phase 6 — Independent verification
Run threat-based tests, packaged Windows E2E, API authorization tests, secret scans over extracted artifacts, tamper/update tests, session/device revocation tests and recovery exercises. Publish a residual-risk register.

## 13. Required tests and acceptance criteria

A release must not be called secure or production-ready until evidence exists for the applicable items.

- Public desktop artifact contains no backend source, production secrets, private signing keys or unintended source maps.
- Renderer cannot access Node, arbitrary filesystem APIs, durable auth tokens or unrestricted IPC.
- Invalid IPC senders/arguments and unauthorized navigation are rejected.
- Server derives identity from validated credentials and rejects cross-account access.
- Client-side license/entitlement changes do not grant server capabilities.
- Revoked sessions/devices lose protected cloud access within the documented revocation window.
- Quota enforcement is server-side and race-safe.
- Local broker rejects unapproved, expired, replayed, out-of-scope and malformed operations.
- Cloud-originated tasks cannot silently execute arbitrary local commands or read arbitrary files.
- Installer and update tampering are detected; invalid signatures/metadata are rejected.
- Store and website channels do not overwrite or update each other's installations unexpectedly.
- Secret scans cover source, Git history where practical, packaged ASAR, installer payloads, logs and release artifacts.
- Backup restore and incident revocation procedures are exercised.
- All relevant existing tests remain green; new security tests exercise real boundaries, not only mocks.

## 14. Out of scope and approval gates

Claude Code must not:
- Change the repository's public/private visibility, license or product identity.
- Merge or close unrelated PRs, or modify PR #198's scope without coordinating with its owner.
- Create or provision paid infrastructure, purchase signing certificates, incur cloud/provider charges, or submit paid Store services.
- Deploy production, rotate live credentials, alter DNS, change billing, or modify production data.
- Delete/migrate user data or remove existing local-first/BYOK behavior.
- Claim penetration testing, signing, Store certification, isolation or production readiness without recorded evidence.

When a change requires one of these approvals, prepare the exact proposed action, cost/risk and rollback plan, then stop for owner approval.

## 15. Audit report format

The first deliverable must be `docs/security/COMMERCIAL_SECURITY_AUDIT.md` on a dedicated implementation branch or PR, containing:

1. Executive summary and current architecture diagram.
2. Repository/branch/commit examined and timestamp.
3. Verified current controls with exact file/test references.
4. Gaps and threat scenarios with severity and exploitability.
5. Existing PR overlap and dependencies (especially PR #198).
6. Smallest safe implementation sequence.
7. Tests run, exact commands and results.
8. Residual risks and owner decisions required.

Do not include exploitable undisclosed vulnerability details in a public audit report. Follow `SECURITY.md` and use a private GitHub Security Advisory for in-scope undisclosed vulnerabilities.

---

**Definition of done:** the current OLYQA product continues to work in its supported local-first mode; the optional Samjuniors-operated hybrid mode has explicit trust boundaries and server-authoritative controls; public client artifacts contain no server secrets or private backend implementation; both Windows channels have independently verified release trust; and every security claim is backed by tests or operational evidence.
