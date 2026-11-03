# ADR 0024: Preserve auxiliary reasoning semantics on Settings readback
Status: accepted; implemented (local acceptance recorded in evidence)
Date / Author: 2026-11-03 / Aro program

Context: GET /api/model/auxiliary converts reasoning_effort using str(value or "")
or None. A YAML false is erased into null, although parse_reasoning_effort and the
auxiliary runtime treat false as explicit disable. ModelSettings maps null to its
inherit choice and sends explicit null on Apply, clearing the task override.
The authenticated real route reproduced this with two temporary profiles.

Decision: project recognized saved effort values onto the existing API
vocabulary using hermes_constants.parse_reasoning_effort: disabled -> "none", valid
effort -> canonical level, missing/empty -> null. Preserve unrecognized raw text
rather than turning it into inheritance or making a read fail with write validation.
The read must never save config. Reuse the canonical parser; do not copy its alias
table, change defaults/runtime reasoning, or add a new endpoint/schema field.

Keep POST semantics: omitted preserves override; explicit null deliberately clears;
a valid value sets it. Keep provider/model/endpoint assignments and siblings intact.
Set to main retains its existing provider/model-only semantics; Reset all remains
the explicitly destructive override reset. No prompt/cache/toolset change.

Alternative: normalize false only in React. Rejected as incomplete: the REST response
has already lost the distinction before the renderer can recover it. Calling the
strict write normalizer during GET is also unsuitable because unknown saved values
must remain inspectable rather than causing a failed whole-page read.

Acceptance: no more than two behavior invariants, including authenticated GET/POST
against actual temporary Alpha/Beta config files under multiplex A-to-B-to-A. Prove
red for false readback on base; cover disable spellings, levels, unset and unknown
values, config-byte preservation on GET, override preservation on read/apply, explicit
null clearing and sibling/profile isolation. Add/extend a focused UI regression showing
Off stays Off when editing a provider/model. Run mandatory backend tests, affected UI,
types/lint and an isolated Electron journey as appropriate. No live provider required.

Roadmap slot: existing P17.1 PR-C Settings continuation. Owner approved with continue
after the audit/proposal. Evidence: ../../.agent/aro-program/evidence/auxiliary-readback-2026-11-03.md.
PROGRAM section12 requires an ADR before changing Hermes core Python.
