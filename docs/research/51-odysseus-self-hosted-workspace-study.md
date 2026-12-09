# Odysseus self-hosted AI workspace — Aro research intake

Date: 2026-11-19  
Status: **RESEARCH ONLY** — no upstream dependency, source import, feature implementation, or authorization to change production behavior  
Reference: https://github.com/odysseus-dev/odysseus  
Pinned upstream: `odysseus-dev/odysseus`, branch `dev`, commit [`9fdeb64a86be0aa7afcbdc701f3ca9954a724eff`](https://github.com/odysseus-dev/odysseus/commit/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff)  
License: **AGPL-3.0-or-later** (see [LICENSE](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/LICENSE)); legal review required before any code integration

## Purpose and product fit

Odysseus describes itself as a self-hosted AI workspace with chat/agents, local and API models, MCP/tools/skills/memory, deep research, blind model comparison, hardware-aware local-model setup, documents, email, notes/tasks/calendar, and image workflows. It runs primarily as a Docker-hosted service; the README identifies `dev` as the newest branch and `main` as more curated.

**Aro distinction:** Aro's primary shipping surface is a Windows Electron agent workspace, with Aro-owned branding, onboarding, provider setup, tools and desktop UX. Odysseus is a reference for *workflow contracts and reliability*, not a reason to copy its broad feature set, frontend, Docker assumptions, or brand. Compare individual verified behaviors against Aro's current implementation before filing feature gaps.

Sources: [README](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/README.md), [ROADMAP](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/ROADMAP.md), [Threat Model](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/THREAT_MODEL.md).

## Candidate patterns — original Aro adaptation only

| Priority | Source-backed pattern | Aro research/adaptation candidate | Verification gate |
| --- | --- | --- | --- |
| **P0 — security** | **Agent turn contract**: capability selection is separate from authorization; `required <= offered <= executable`, immutable tool schemas and dispatcher-side action approvals | Review Aro runtime adapters, provider/tool dispatch and approval flow for the same invariant across local and optional remote runtimes; preserve untrusted-content boundaries | Refusal, prompt injection, permission escalation, unsupported-tool and compound-intent regression tests |
| **P1 — reliability** | **Durable background research delivery**: origin-chat ownership, durable job records, restart reconciliation, idempotent delivery and source-linked reports | Compare with Aro's existing automations/tasks and chat session persistence; design an optional origin-linked research handoff without transcript duplication | Resume after crash, owner isolation, duplicate callbacks, background/foreground collision, report provenance |
| **P1 — skill quality** | **Skills lifecycle**: Draft / Approved / Built-in visibility, confidence/audit gates, bounded retries, recoverable archives and on-demand procedure loading | Compare with Aro's existing skill discovery/curation; adopt only missing review states and evidence-based promotion | Skill provenance, untrusted instructions, rollback, duplicate detection, clear user approval |
| **P1 — install resilience** | **Pinned deployment and fresh-install testing**: immutable image revisions and explicitly documented private-network trust assumptions | Apply *concept* to reproducible Aro Windows installer, pinned runtime and clean-user launch; do not add a Docker requirement | Clean Windows account, no developer Python/uv, offline first paint, provider setup, update/rollback |
| **P2 — model selection** | **Blind model comparison and hardware-aware model cookbook** | Explore a bounded Aro model A/B comparison and local-model discovery, without changing current provider billing/BYOK ownership | Separate measured usage from estimated cost; identical prompts/config; transparent model/provider attribution |
| **P2 — research UX** | **Multi-step deep research with source-linked reports** | Explore research progress in Aro's existing chat/tool timeline, using canonical session IDs and bounded service ownership | Source verification, task cancellation, artifact persistence and completion evidence |
| **P3 — broad workspace** | Documents, email, notes, tasks and calendar | Defer; do not turn Aro into an unrelated general-purpose personal-information suite merely for parity | Product fit, privacy review, Windows UX prototype and owner approval |

### Architectural notes

1. **Turn boundaries:** [`docs/AGENT_TURN_CONTRACT.md`](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/docs/AGENT_TURN_CONTRACT.md) separates selecting tools, validating the frozen offered set, dispatcher authorization and rendering/stream ownership. In Aro, evaluate this at the Aro-owned runtime adapter/agent supervisor boundary; never let model-selected capability imply privilege. Compound tasks must not silently report success after only one tool family completes.
2. **Background work:** [`docs/BACKGROUND_TOOL_JOBS.md`](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/docs/BACKGROUND_TOOL_JOBS.md) documents origin-chat job ownership, crash reconciliation, idempotent message delivery and no forced navigation of the current chat. Aro should reuse existing job/session storage rather than add a second state authority.
3. **Skills:** [`docs/skills-lifecycle.md`](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/docs/skills-lifecycle.md) documents reviewable skill states, automatic audit throttling and progressive disclosure. Check Aro's current skill-curation implementation first. Do not assume this is a missing Aro capability.
4. **Trust model:** [`THREAT_MODEL.md`](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/THREAT_MODEL.md) explicitly treats Odysseus as a privileged self-hosted admin console on a private network, with role-scoped shell/files/MCP tools. That is **not** a security endorsement for internet-facing deployment or direct adoption. Aro's Electron main/preload boundary, local secrets, optional gateway exposure, tool approvals and remote-user permissions need their own threat model.
5. **Frontend scope:** [`docs/frontend-architecture/assessment.md`](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/docs/frontend-architecture/assessment.md) describes a different frontend/bootstrap architecture. Reference the audit methodology (inventory, lazy loading, ownership, side-effect isolation), **not** its visuals or UI implementation. Continue Aro design-system + Vercel UI SDK work independently.
6. **Evaluation discipline:** [`docs/runtime-decomposition/COMPARISON_PROTOCOL.md`](https://github.com/odysseus-dev/odysseus/blob/9fdeb64a86be0aa7afcbdc701f3ca9954a724eff/docs/runtime-decomposition/COMPARISON_PROTOCOL.md) distinguishes task success, executed tool effects, claimed completion, measured versus estimated token usage, and stable experiment identities. Valuable for Aro runtime independence and agent benchmarking.

## Research-only next actions

1. Compare Aro's current tool approvals/agent runtime against the pinned turn-contract invariant. Record specific gaps *with test evidence*, not general parity claims.
2. Compare Aro task, session and skill lifecycle against Odysseus's durable background-job and skills-lifecycle patterns. Prefer small original adaptations and reuse existing state owners.
3. Design a small, opt-in model-comparison experiment, keeping Aro BYOK/provider billing and data residency clear. Do not implement without scoping.
4. Keep the ongoing Aro startup independence, branding, desktop typography and Vercel UI SDK tracks separate from this research.
5. For any candidate, prepare a short architecture decision, threat-model delta, original code changes and independent review before implementation.

## Provenance and license boundary

- All assertions above are based on the **pinned documentation** at `9fdeb64a86be0aa7afcbdc701f3ca9954a724eff`; no source code or assets were copied into Aro.
- **AGPL-3.0-or-later is materially different from permissive MIT.** Do not vendor, port substantial implementation, copy frontend assets, or integrate runtime code into Aro without a distribution/network-use analysis and explicit legal approval. Researching architectural ideas and implementing original behavior is the safe default.
- No UI implementation, agent execution, security test, or model comparison against Odysseus was performed during this research intake. Its published features are **maintainer claims**, not independently validated performance/security results.
- Keep future updates version-pinned; `dev` is a moving branch.
