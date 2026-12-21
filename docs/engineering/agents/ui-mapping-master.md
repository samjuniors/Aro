<!-- Moved verbatim from the root AGENTS.md on 2026-12-21 to keep the always-loaded
     instructions small. Root AGENTS.md and apps/desktop/AGENTS.md point here. -->

# ARO / HERMES UI MAPPING MASTER

> **Mandatory:** Any agent performing OLYQA prototype → Desktop UI mapping must read this section before changing `apps/desktop`. The prototype is the visual/UX source of truth; Hermes is the complete functional source of truth.

## 1. Core rule

**Do not copy the prototype literally. Translate it.**

- **OLYQA Prototype** defines visual language, information architecture, interaction patterns, hierarchy, composition, and UX intent.
- **Hermes** defines functional capability, authoritative state, actions, RPC contracts, runtime, backend, sessions, tools, models, permissions, files, Git, terminal, voice, and live data.
- Production = **OLYQA design language + complete Hermes functionality**.

## 2. Semantic mapping, not name matching

Prototype and Hermes intentionally use different vocabulary. Never map by component name, filename, label, or terminology alone.

For every prototype concept:

1. Determine what it means to the user.
2. Identify the Hermes capability representing that meaning.
3. Trace the authoritative Hermes state/store/hook.
4. Trace the Hermes action/RPC.
5. Build the OLYQA visual control around that real capability.
6. Determine what happens when it is unavailable.
7. Check whether Hermes has important additional functionality the prototype does not show.

Use:

```
PROTOTYPE CONCEPT
      ↓
SEMANTIC MEANING
      ↓
HERMES CAPABILITY
      ↓
HERMES STATE / STORE / HOOK / ACTION / RPC
      ↓
ARO PRESENTATION
```

### Example

If the prototype displays:

**Agent · ● Ready**

but Hermes uses gateway/runtime/session terminology, do **not** search for a Hermes component literally named `Ready`.

Determine what Hermes state actually means:

> the active agent/runtime can accept and execute work

Then compose the appropriate real Hermes signals and present them as the OLYQA Ready indicator.

Never invent `ready = true`.

Other examples:

| OLYQA concept | Hermes may represent it with | Rule |
|---|---|---|
| Agent | session + runtime | map semantic meaning |
| Ready | gateway/runtime/session readiness | derive from real state |
| Code | workspace/project/coding context | use real workspace/session state |
| Session | `$sessions` + `openSession()` | use real session lifecycle |
| Model | `$model`, `$provider`, model options | use live model state |
| Permissions | Hermes approval configuration | translate verified semantics |
| Context | `useContextBreakdown()` | use live telemetry |
| Changes | review/git state | use live review/Git state |
| Plan | Hermes todos | use live todo state |
| Terminal | Hermes terminal/PTy | use real terminal capability |

## 3. Prototype is NOT the feature ceiling

Evaluate every capability in both directions.

### A. Prototype + Hermes

Reproduce the prototype UX and connect it to Hermes.

### B. Prototype only

Do not fake it.

Search Hermes for an equivalent capability first. If none exists, omit it or show an honest unavailable state and document the gap.

### C. Hermes only

**Do not remove it because the prototype does not show it.**

Find the natural OLYQA location and extend the prototype's design language using its:
- typography
- spacing
- radius
- borders
- shadows
- iconography
- color tokens
- chip/card/popover/disclosure grammar
- interaction density

Examples of possible locations include overflow menus, contextual actions, secondary toolbars, right-rail sections, session actions, or contextual popovers. Choose based on actual capability and information architecture.

## 4. Required capability inventory

Before declaring a surface complete, perform both:

**Prototype → Hermes**
> What Hermes capability powers every prototype concept?

**Hermes → OLYQA**
> What important Hermes functionality is currently invisible, and where should it live?

A migration is incomplete if it achieves visual similarity by deleting important Hermes functionality.

## 5. Functional authority

Hermes remains authoritative for:

- sessions and session lifecycle
- messages and streaming
- model/provider selection
- reasoning
- permissions/approvals
- tools and execution
- attachments
- voice
- workspace/cwd
- Git/worktrees
- review/diffs
- todos
- terminal/PTy
- MCP/connectors
- context telemetry
- backend execution
- Electron/native capabilities

OLYQA may reorganize and present these differently, but must not replace their authoritative state.

## 6. Never duplicate Hermes state

Do not create local state that duplicates a Hermes state machine.

Bad:
```ts
const [ready, setReady] = useState(true)
```

when Hermes already exposes readiness.

Bad:
```ts
const [selectedModel, setSelectedModel] = useState(...)
```

when Hermes owns the model.

Bad:
```ts
const [tokenPercent, setTokenPercent] = useState(62)
```

when Hermes exposes context telemetry.

Local state is fine for purely presentational concerns such as popover visibility, hover, temporary expansion, animation phase, or an unapplied search query.

## 7. Never fake functionality

Never add fake:
- sessions
- agents
- readiness
- models
- token counts
- Git status
- terminal output
- tool results
- approvals
- MCP servers
- worktrees
- provider state

If a capability cannot connect to real Hermes behavior, stop and report the exact gap.

## 8. Structural fidelity, not a token pass

When production hierarchy differs from the prototype, change the production JSX/component structure.

Do not try to force fundamentally different structures together with increasingly complex CSS.

Visual fidelity includes:

1. component/DOM hierarchy
2. composition
3. width/height
4. positioning
5. padding
6. gaps
7. alignment
8. typography hierarchy
9. iconography
10. borders/radius
11. shadows
12. colors/tokens
13. hover/active/disabled states
14. streaming/loading states
15. responsive behavior
16. animation

A few colors, rounded corners, and CSS variables do **not** constitute a prototype migration.

## 9. Preserve Hermes behavior under rebuilt structure

Rebuilding production JSX is allowed and often required.

Examples:

- Prototype model selector → OLYQA model selector shell → existing Hermes model state/action
- Prototype Send → OLYQA Send → Hermes submit
- Prototype Stop → OLYQA Stop → Hermes cancellation/halt
- Prototype Ready → OLYQA Ready → real Hermes runtime/session/gateway state
- Prototype Context ring → OLYQA Context ring → `useContextBreakdown()`

## 10. Prototype data is never production data

Never import prototype:
- demo sessions
- fake messages
- mock agents
- seeded Git changes
- fake token percentages
- fake terminal output
- catalog data
- fake MCP servers
- simulated tool results

Empty live state is preferable to fabricated data.

## 11. Visual QA is separate from functional QA

Passing TypeScript/tests proves behavior, not visual parity.

For visual work:

```
Prototype
   ↓
Production at same viewport/state
   ↓
side-by-side comparison
   ↓
identify geometry/hierarchy differences
   ↓
fix
   ↓
repeat
```

Do not claim visual parity without actually comparing the running UI.

## 12. Required mapping table

For every significant surface, produce before implementation:

| Prototype Concept | User Meaning | Prototype UI | Hermes Source | Hermes Action | OLYQA Production Surface | Hermes-Only Capability |
|---|---|---|---|---|---|---|

Also answer:

1. What does the user think this control means?
2. What Hermes capability performs it?
3. What Hermes state determines its displayed value?
4. What happens when unavailable?
5. What Hermes capability is missing from the prototype?
6. Where should that capability live?
7. Is the control presentation-only or stateful?
8. Is there already a Hermes control that must be reused?
9. Will a JSX restructure preserve Hermes behavior?
10. What test proves it?

## 13. Scope discipline

If the task says **"implement the composer footer"**, only implement the composer footer.

Do not simultaneously redesign the sidebar, transcript, titlebar, right rail, terminal, or session header.

Required loop:

**map → implement → typecheck/tests → run → visually inspect → stop**

This makes visual review deterministic.

## 14. Safe extension rule

Do not modify Hermes backend semantics merely to make the prototype easier to port.

Do not change gateway contracts, agent state machines, streaming protocols, session semantics, or Electron IPC unless a genuinely missing capability is discovered and the change is explicitly justified.

If a bridge/backend change is actually necessary, document:
1. missing capability;
2. closest existing capability;
3. why renderer-only implementation is insufficient;
4. exact boundary changed;
5. compatibility impact;
6. tests.

## 15. Final product principle

The goal is NOT:

> "Make Hermes look exactly like the prototype."

The goal is:

> **Make Hermes feel like the OLYQA product without losing Hermes capability.**

```
ARO VISUAL LANGUAGE
        +
ARO INFORMATION ARCHITECTURE
        +
COMPLETE HERMES CAPABILITY SET
        +
HERMES AUTHORITATIVE STATE
        +
HERMES BACKEND / RPC
        =
ARO DESKTOP
```

Any agent working on OLYQA UI mapping should treat this section as the first-pass contract before inspecting or modifying production UI.


## 16. Prototype-required functionality may require real Hermes implementation

**Important exception to "renderer-only" thinking: if the prototype intentionally designs a real user-facing capability that Hermes does not currently provide, the agent must not simply remove, fake, or visually downgrade that capability.**

The migration goal is both:

> **prototype visual/interaction fidelity AND complete real functionality.**

If a prototype control or workflow represents a useful product capability that is genuinely absent from Hermes:

1. Identify the missing capability precisely.
2. Search the entire Hermes codebase for an existing partial/equivalent capability before adding anything.
3. If no adequate capability exists, **implement the missing functionality in Hermes at the correct architectural layer**.
4. Expose it through the existing Hermes state/action/RPC/IPC patterns.
5. Then build the OLYQA presentation on top of that real capability.
6. Add tests for the new capability and its renderer integration.
7. Keep the implementation general and reusable; do not hard-code it solely for the prototype.
8. Do not invent fake data or simulated behavior while the real capability is being implemented.

### This means prototype gaps can become product requirements

A prototype feature is not automatically "fake" merely because Hermes does not currently implement it.

For example, if the prototype genuinely provides a useful:
- composer action;
- session workflow;
- search interaction;
- terminal operation;
- workspace operation;
- model/provider interaction;
- approval workflow;
- context operation;
- project interaction;
- agent/runtime control;

and Hermes lacks the underlying capability, the correct response may be to **add that capability to Hermes**, not to delete the UI.

The agent must distinguish:

**Prototype-only decoration**
→ do not create backend functionality.

**Prototype-designed product behavior**
→ implement the real Hermes capability if it is missing.

### Architecture rule for missing capabilities

Do NOT bypass Hermes architecture by placing business logic directly inside an OLYQA React component.

Use the appropriate existing layer:

```
OLYQA UI
   ↓
Desktop state/action adapter
   ↓
Hermes desktop gateway / RPC / service boundary
   ↓
Hermes capability
   ↓
real runtime/backend state
```

The exact layer must be determined from the existing architecture. Do not guess.

### Before adding a Hermes capability

The agent must document:

| Question | Required answer |
|---|---|
| What prototype behavior requires it? | Exact user-facing behavior |
| Why is existing Hermes insufficient? | Existing capability search |
| Where should the capability live? | Correct Hermes architectural layer |
| What is the authoritative state? | Store/service/runtime state |
| What action/API changes it? | Existing or new contract |
| What does failure look like? | Honest UI state |
| How is it tested? | Unit/integration/E2E as appropriate |
| Does it benefit non-OLYQA Hermes clients? | Prefer reusable capability |

### Do not use the safety rail as an excuse for incomplete migration

The rule "do not modify Hermes backend semantics merely to make the prototype easier to port" means:

**Do not mutate Hermes semantics unnecessarily.**

It does **not** mean:

**Never add a genuinely missing capability.**

If a prototype interaction requires a real capability and there is no existing Hermes equivalent, implementing that capability is part of the migration when justified.

### Example

If the prototype has a meaningful control:

```
[ Agent ] ● Ready
```

and Hermes has no reliable user-facing readiness concept:

- do not render a fake green dot;
- determine what readiness actually means;
- design the appropriate Hermes runtime/session readiness state;
- expose it through the correct boundary;
- render the OLYQA control from that real state.

If the prototype has a feature that genuinely requires new backend behavior:

```
Prototype interaction
       ↓
missing capability discovered
       ↓
implement Hermes capability
       ↓
expose real state/action
       ↓
OLYQA UI presentation
```

That is a valid and sometimes required migration path.

### Definition of done for a missing capability

A missing prototype capability is complete only when:

- the real Hermes capability exists;
- its state is authoritative;
- the OLYQA UI is driven by that state;
- user actions invoke the real implementation;
- failures are represented honestly;
- no mock/demo state is used;
- relevant tests pass;
- the feature is not unnecessarily coupled to prototype-only code.
