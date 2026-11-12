# ADR0027: Browser panel adaptation

Status: implemented in source; live acceptance blocked
Date: 2026-11-12

The owner requested the Codex browser workflow and feel in Aro. Codex Desktop remains a black-box reference. The observed grouping, rounded address/tab treatment, labeled annotation and page overflow are implemented with Aro's existing primitives, typography, palette and Electron guest capabilities.

Browser chrome is a scoped exception to the general control-radius rule: navigation, annotation and address use capsule geometry; other app controls retain their established roles. Hover and focus use shared tokens, and motion follows Aro's reduced-motion settings. No Codex motion durations were measured.

The renderer owns ephemeral zoom presentation, viewport presets and menu state. Electron continues to own guest zoom, capture and external actions. Existing session ownership, annotation, remote HTML and gateway boundaries remain intact. A development checkout's validated PM launcher precedes its historical venv; a valid explicit Python override retains priority.

Alternatives: restyling the whole shell would exceed this request; a second browser implementation would duplicate the existing pane; changing Python packages would not fix the reproduced ABI mismatch. The existing production preview pane is extended instead.

Unfinished acceptance: exact visual/motion equivalence, native guest interaction and the unimplemented find/print/data/extension management options. Device presets constrain maximum width rather than emulate hardware. Current Computer Use permission denials prevent a visual finish pass. See [research47](../research/47-teardown-browser-panel.md).
