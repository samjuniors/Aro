# Auxiliary reasoning capability presentation
Date: 2026-11-03. Status: APPROVED and locally implemented.
Scope: existing P17.1 PR-C, auxiliary editor only. No backend policy change.

## Verified gap and retained contract
Before implementation, ModelSettings used the applied main model's capabilities for
its default controls but rendered the auxiliary reasoning Select unconditionally. A draft model
with catalog reasoning=false therefore still offers every effort level. A temporary
desired-visibility assertion failed on current production source; unknown capability
remained editable. Log .cache/aux-capability-red.log:1failed1passed37skipped,exit1.
The retained invariant verifies changing to known-false/unknown models preserves the
saved High override in the assignment payload. It does not freeze irrelevant controls.

Independent sources inspected: model-settings.tsx auxiliary draft/editor; lib/model-options.ts
currentModelCapabilities/findCatalogProvider; inventory.py::_apply_capabilities; backend
auxiliary wire-recovery tests. Catalog false is metadata, not proof a live call cannot
reason; unknown defaults to editable reasoning. Mandatory-reasoning disable policy is
a separate concern and must not be folded into this change.

## Recommended implementation
| Draft model metadata | Initial editor | Explicit editing |
| --- | --- | --- |
| reasoning=false | Reported-unsupported note; retain override/summary | Edit reasoning override action reveals existing Select |
| reasoning=true | Existing Select | Existing editing |
| Unknown/unreported | Existing Select | Existing editing |

Use the draft provider/model capability via existing catalog lookup; never the main
model's capabilities or provider-name heuristics. No new fetch, endpoint or resolver.
For known false, copy: This model reports no reasoning support. Action: Edit reasoning
override. Keep the saved/draft effort and inherit sentinel intact while hidden.
Apply must continue to send the existing selected value; opening/disclosing cannot save.
Disclosure is local to task/provider/model identity and resets when that identity changes,
without resetting the draft's effort. Use a narrow existing-style field component if
needed, existing Select/Button primitives, translated copy and keyboard focus on reveal.
Preserve raw/saved override summary, Off, inheritance, cancellation, profile request scope,
provider aliases and all existing assignment APIs. Do not hide the explicit editing action
merely because the stored value is inherit; users must be able to override stale metadata.

## Rejected alternatives
Clear the effort when switching to a nonreasoning model: destroys saved intent.
Permanently disable the Select: prevents correction when catalog metadata is stale.
Use main-model capability: applies the wrong model's metadata to the auxiliary draft.
Copy supported effort lists or wire policy: duplicates backend clamping and recovery.

## Acceptance after approval
Known-false/true/unknown drafts, alias/provider/model changes, disclosure reset, saved
High/Off/inherit preservation, no write on reveal, deliberate changes only on Apply,
keyboard/focus and actual profile-owned read/write must pass. Extend the retained
invariant and existing real Electron journey using actual catalog/config paths.
Complete types, scoped lint, affected UI, raw-visual/translation checks and current
source build; preserve previously accepted auxiliary readback and speed/link journeys.
No dependency, config migration, runtime reasoning or prompt/cache change.

Owner approved this recommendation with continue. Implemented using a narrow keyed
AuxiliaryReasoningField and existing draft catalog lookup, without backend changes.
Evidence: ../../.agent/aro-program/evidence/aux-disclosure-2026-11-03.md.
G0 and whole Settings/release gates remain open.
