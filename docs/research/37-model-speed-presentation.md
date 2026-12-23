# Model speed policy presentation - proposal
Date: 2026-11-03. Status: APPROVED; implementation and local validation recorded below.
Roadmap: existing P17.1 Settings/PR-C continuation. No new phase or backend feature.

## Verified question and evidence
Can Model Settings honestly display saved auto/cold without rewriting them?
ModelSettings.isFastTier only recognizes fast/priority/on/ultrafast; auto/cold both
render aria-checked=false. A temporary presentation assertion failed for both modes
on current source (2 failed; exit1). Log .cache/model-speed-presentation-red.log.
The retained two invariant cases assert viewing makes no save or config mutation;
they do not freeze the misleading unchecked state as the desired contract.

Independent code paths checked: agent/fast_mode.py parses auto/cold and opens bounded
windows; ModelSettings renders its binary control from a narrower static-tier set.
hermes_cli/web_server_config.py already exposes service_tier choices including auto/cold;
config-subpages.ts and constants.ts already place that field in Advanced/Runtime.
Opening the page is read-only; toggling the current switch writes fast/normal.

## Recommended bounded implementation
| Saved policy | Model main-page presentation | Editing |
| --- | --- | --- |
| auto | Fast: Automatic - each turn | Edit speed policy -> existing Advanced/Runtime field |
| cold | Fast: First turn only | Same existing field |
| Normal/static fast tiers | Existing Fast switch | Existing sparse fast/normal patch |

Normalize the saved policy for display using trim/lowercase. Render a small read-only
policy label for auto/cold instead of the unchecked switch. Use existing text/button
primitives and translated copy; retain current model capability gating and Codex layout.
The edit link targets /settings?tab=config:advanced&page=runtime&field=agent.service_tier
and must preserve the Settings request profile. It must neither save nor reset a policy.
Do not display a live fast-status badge: saved policy does not prove the time window,
provider capacity or request override is currently active. Avoid promising fast billing.
Keep fast_auto_seconds, ultrafast, aliases and backend/provider resolution unchanged.

## Alternative
Replace the switch with a full speed-mode selector. This exposes advanced policies
on the main page and duplicates the existing schema-driven editor; larger scope.
Showing the bounded modes as simply On would hide their limited-time semantics.

## Acceptance for implementation
- Saved auto/cold and custom window values survive opening, page changes and explicit links.
- Mode labels remain accurate with whitespace/case; static switch writes only its key.
- Keyboard activation of Edit reaches the existing field under the selected profile.
- Capability gating, unknown metadata, other profile settings and hidden values survive.
- Two preservation cases become presentation/link regressions; existing component/search
  contracts, full typecheck, scoped lint and real Electron mode/link journey pass.
- No new endpoint, dependency, env var, runtime tier or prompt/toolset change.

Owner approved this recommendation with "continue" after the proposal was presented.
Implementation uses three translated strings, existing Link/Button primitives and the
existing Advanced editor. Evidence: ../../.agent/aro-program/evidence/model-speed-labels-2026-11-03.md.
Whole Settings/G0/release gates remain open.
