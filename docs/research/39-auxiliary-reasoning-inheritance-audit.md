# Research 39: Auxiliary reasoning effort inheritance versus runtime precedence

Date: 2026-11-03. Baseline: codex/notion-roadmap-continuation @ 0c9d610b9c; Windows.
Investigation for Next exact work item 16: audit whether `inherit · main model effort` matches
actual auxiliary reasoning precedence at runtime.

## Question
Does an unset auxiliary task reasoning effort (`reasoning_effort: null` or omitted in `config.yaml`)
inherit the main conversation model's reasoning effort (`agent.reasoning_effort` or
`agent.reasoning_overrides[main_model]`) at runtime?

## Verified runtime trace

1. `hermes_constants.py::resolve_reasoning_config(cfg, model)`:
   - Resolves `agent.reasoning_overrides[model]`, falling back to global `agent.reasoning_effort`.
   - Consumer audit: called exclusively by `agent_runtime_helpers.py`, `chat_completion_helpers.py`,
     `curator.py`, and `moa_loop.py`. It is NEVER called by `agent/auxiliary_client.py` for general
     auxiliary tasks (vision, compression, title_generation, skills_hub, review, triage, etc.).

2. `agent/auxiliary_client.py::_get_task_extra_body(task)` (lines 6444-6473):
   - Reads `auxiliary.<task>.reasoning_effort`.
   - If effort is unset (`None` or `""`), it does NOT inject a `reasoning` key into `extra_body`.
   - It does not inspect `agent.reasoning_effort` or the main model's settings.

3. `agent/auxiliary_client.py::_merge_call_extra_body` (lines 6730-6777):
   - When no task reasoning effort is set, destination projection (`projection.reasoning_extra`)
     or the provider's default thinking behavior applies.
   - The main model's effort is never forwarded or inherited.

4. UI presentation (`apps/desktop/src/i18n/en.ts` line 1797):
   - Currently reads: `inheritMainEffort: 'inherit · main model effort'`.
   - Selecting `__inherit__` sends `reasoning_effort: null`, which removes the key from config.
   - In reality, an unset effort means inheriting the **route/model default**, NOT the main model effort.

## Precedence ladder for auxiliary reasoning
1. Explicit per-call kwargs (e.g. `_reasoning_config` per MoA slot or explicit caller argument).
2. Configured task override (`auxiliary.<task>.reasoning_effort` or `extra_body.reasoning`).
3. Destination route / provider profile default (`projection.reasoning_extra`).
4. Rejection adaptation: mandatory floor (`with_reasoning_floor`) or unsupported strip.

## Recommendation
Do NOT create a speculative inheritance bridge in core Python (narrow core invariant).
Update the UI copy in `apps/desktop/src/i18n/en.ts` from:
`'inherit · main model effort'` -> `'inherit · route default'` (or `'inherit · model default'`).
This keeps `'inherit'` in the text (preserving test contracts), accurately reflects reality,
and removes false expectations.

