# Research — Aro / SamAgent

Research folder for the Aro rebrand and desktop redesign — lives in-repo at `docs/research/`. Subject: **SamAgent**, a fork of Nous Research's Hermes Agent rebranded by samjuniors as the **Aro family**. The runnable prototype lives at [`prototype/`](../../prototype/).

## Index

| Doc | What it is |
|---|---|
| [01-competitive-analysis.md](01-competitive-analysis.md) | The agent-tool landscape (Codex app, Cursor, Zed, Claude Code + 8 more) — strengths, weaknesses, and UX lessons to steal for Aro Desktop. |
| [02-gap-analysis.md](02-gap-analysis.md) | Capability matrix: Aro vs Codex App vs Cursor vs Zed vs Claude Code across 13 axes; Aro's moats, gaps, and where it can win. |
| [03-redesign-plan.md](03-redesign-plan.md) | The 8-phase (P0–P7) Aro Desktop redesign plan, plus the 3 implementation options (restyle / new frontend / ACP) with a recommendation. |
| [04-rebrand-log.md](04-rebrand-log.md) | What the surface-rebrand commit `2ed2492` changed, and the remaining deep-rebrand TODO list (`~/.aro`, `aro://`, module renames, signing, update feed). |
| [05-prototype-spec.md](05-prototype-spec.md) | Spec for the first Aro Desktop prototype (Next.js 16 single route): shell, chat canvas with tool timeline, tasks board, context inspector, ⌘K palette, live AI backend. |
| [06-prototype-vs-hermes-integration.md](06-prototype-vs-hermes-integration.md) | **Current.** The attached design system (now the Aro Workbench prototype) vs. the Hermes/SamAgent codebase: capability matrix, what to port into `apps/desktop` (phases R1–R7), what to add to the prototype next (P-A…P-F). Round 2: all §5 decisions resolved and executed — Option A confirmed with **R1 shipped** (additive design-system port at `apps/desktop/src/aro/`), and **P-A…P-F shipped** in the prototype (automations, memory graph, hunk review, live-backend toggle, onboarding, artifacts). |
| [07-desktop-interaction-audit.md](07-desktop-interaction-audit.md) | **Phase 7A audit.** Compares the supplied Codex Desktop screenshots with the current Aro Desktop source and records the interaction map, persistence evidence, gaps, and proposed Phase 7B decisions. |
| [08-defects-ledger.md](08-defects-ledger.md) | Ledger of tracked defects, reproduction steps, and fixes. |
| [09-clean-machine-matrix.md](09-clean-machine-matrix.md) | Clean machine smoke matrix and testing coverage. |
| [10-backend-todo-inventory.md](10-backend-todo-inventory.md) | Backend wiring inventory and TODO resolution ledger. |
| [11-backend-wiring-specs.md](11-backend-wiring-specs.md) | Architectural and wiring specs for backend services. |
| [12-failure-matrix.md](12-failure-matrix.md) | Audio and system failure mode matrix and tests. |
| [13-v1-features-selection.md](13-v1-features-selection.md) | v1 feature scope and 5 vertical slices selection. |
| [14-slice1-diff-review-spec.md](14-slice1-diff-review-spec.md) | Slice 1: Diff-first visual review & checkpoint rollback spec. |
| [15-slice2-cost-hud-spec.md](15-slice2-cost-hud-spec.md) | Slice 2: Ambient cost HUD & proactive quota guard spec. |
| [16-slice3-tasks-board-spec.md](16-slice3-tasks-board-spec.md) | Slice 3: Parallel subagent work-graph & tasks board spec. |
| [17-slice4-browser-preview-spec.md](17-slice4-browser-preview-spec.md) | Slice 4: In-app responsive web & dev-server preview spec. |
| [18-slice5-ide-deep-link-spec.md](18-slice5-ide-deep-link-spec.md) | Slice 5: One-click IDE deep link & editor handoff spec. |
| [19-motion-language.md](19-motion-language.md) | **Phase 14.** Motion language, animation inventory, tokens contract, and frame budget. |
| [20-hero-moments-traces.md](20-hero-moments-traces.md) | **Phase 14.** Hero moments criteria, frame-timing traces, and ambient space layer budget. |
| [21-privacy-network-map.md](21-privacy-network-map.md) | Privacy and network egress boundaries map. |
| [22-test-pyramid-and-benchmarks.md](22-test-pyramid-and-benchmarks.md) | Test pyramid, test duration budgets, and benchmark harnesses. |
| [23-legal-brand-inventory.md](23-legal-brand-inventory.md) | Legal brand, trademarks, and third-party notices inventory. |
| [24-beta-program-runbook.md](24-beta-program-runbook.md) | Beta testing program, user cohorts, and feedback triage runbook. |
| [25-release-notes-and-rollback.md](25-release-notes-and-rollback.md) | Release notes templates, packaging validation, and rollback protocols. |
| [26-go-no-go-checklist.md](26-go-no-go-checklist.md) | Go/no-go release gates checklist. |
| [27-automation-and-release-runbook.md](27-automation-and-release-runbook.md) | Release packaging, CI automation, and MSIX signing runbook. |
| [28-roadmap-intake-phase-18.md](28-roadmap-intake-phase-18.md) | Phase 18 forward roadmap intake and backlog. |
| [29-hermes-upstream-backend-audit.md](29-hermes-upstream-backend-audit.md) | Upstream backend architectural audit and dependency trace. |
| [30-m0-baseline-checkpoint.md](30-m0-baseline-checkpoint.md) | M0 source/protection/CI evidence, focused syntax repair, HOLD gates and rollback. |
| [31-settings-inventory.csv](31-settings-inventory.csv) | Partial per-setting dependency inventory; incomplete traces and removal approval gates are explicit. |
| [32-settings-local-checkpoint.md](32-settings-local-checkpoint.md) | Local implementation checkpoint for Desktop settings refactoring. |
| [33-codex-shell-palettes.md](33-codex-shell-palettes.md) | Codex-inspired shell palette tokens, dark/light themes, and contrast validation. |
| [34-providers-credentials-audit.md](34-providers-credentials-audit.md) | Audit of model provider keys, credential storage, and OAuth device code flows. |
| [35-voice-provider-parity.md](35-voice-provider-parity.md) | Local PR-C audit: voice provider parity across chained vs live streaming modes. |
| [36-three-source-intake.md](36-three-source-intake.md) | Multi-source intake analysis across Hermes, DeepSeek, and Harness². |
| [37-model-speed-presentation.md](37-model-speed-presentation.md) | Presentation of bounded model inference speed policies. |
| [38-auxiliary-reasoning-capabilities.md](38-auxiliary-reasoning-capabilities.md) | Progressive disclosure of auxiliary reasoning controls based on model capabilities. |
| [39-auxiliary-reasoning-inheritance-audit.md](39-auxiliary-reasoning-inheritance-audit.md) | Auxiliary reasoning effort inheritance and fallback precedence audit. |
| [40-pr-c-progressive-disclosure-and-pr-d-provider-billing-audit.md](40-pr-c-progressive-disclosure-and-pr-d-provider-billing-audit.md) | Progressive disclosure audit and provider billing separation (Nous vs Aro). |
| [41-cross-interface-agent-profiles.md](41-cross-interface-agent-profiles.md) | Cross-interface agent profile synchronization across Desktop, Web, and CLI. |
| [42-openai-apps-sdk-ui-and-desktop-polish.md](42-openai-apps-sdk-ui-and-desktop-polish.md) | OpenAI Apps SDK visual grammar and desktop UI/UX polish integration. |
| [43-deep-rebrand-and-billing-ledger.md](43-deep-rebrand-and-billing-ledger.md) | Canonical deep rebrand before/after register and billing decoupling architecture. |
| [44-aro-onboarding-redesign-spec.md](44-aro-onboarding-redesign-spec.md) | Independent brief for runtime, provider, workspace and returning-user entry. |
| [45-deepseek-harness-onboarding-study.md](45-deepseek-harness-onboarding-study.md) | Source research and Aro onboarding adaptation decisions. |
| [46-reference-exact-install-onboarding.md](46-reference-exact-install-onboarding.md) | Live installer measurements and the replacement onboarding brief. |
| [47-teardown-browser-panel.md](47-teardown-browser-panel.md) | Browser chrome comparison, partial adaptation, startup ABI finding and blocked live acceptance. |
| [48-aro-billing-unit-economics-and-dead-code-audit.md](48-aro-billing-unit-economics-and-dead-code-audit.md) | Billing & Nous isolation audit, safe dead-code inventory, Paddle vs Stripe evaluation, and unit economics proposal. |
| [49-aro-independent-runtime-verification-and-review.md](49-aro-independent-runtime-verification-and-review.md) | Windows acceptance evidence, independent review resolution, and known gaps for Aro runtime & billing independence. |
| [51-odysseus-self-hosted-workspace-study.md](51-odysseus-self-hosted-workspace-study.md) | Pinned Odysseus self-hosted workspace study: agent turn contracts, background research, skills, local models, security, and AGPL licensing boundaries. |

Brand guidelines: [`../brand/BRAND.md`](../brand/BRAND.md).  
Protected Rebrand Registry: [`../../.agent/aro-program/REBRAND-MIGRATION-REGISTRY.md`](../../.agent/aro-program/REBRAND-MIGRATION-REGISTRY.md).
