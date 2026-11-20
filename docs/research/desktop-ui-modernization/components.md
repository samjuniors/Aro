# Aro desktop components and SDK adoption

The desktop uses @ui-sdk/core and @ui-sdk/react 0.1.0-beta.9. The SDK supplies behavior, and the Aro tokens supply the visual treatment. The existing [desktop design system](../../../apps/desktop/DESIGN.md) defines the typography roles, palette, spacing, elevations, and motion rules. API references are the [Vercel UI repository](https://github.com/vercel-labs/ui), [UI SDK documentation](https://ui-sdk.dev/docs), and the installed package docs for the pinned beta.

| Surface | Canonical implementation | Adoption and behavior |
| --- | --- | --- |
| Buttons, icon buttons, inputs, textarea, chips, badges, panel, empty state | `src/aro/ui.tsx` and host `src/components/ui` controls | Existing variants and semantic tokens. Native button/input semantics; existing feature APIs stay in place. |
| Aro action menus and selection | Aro Menu and Select in `src/aro/ui.tsx` | UI SDK menu/select parts own keyboard navigation, selection and focus return. Existing shared Radix menus, context menus and selects retain their contracts. |
| Aro dialog and confirmation | Modal and Confirm in `src/aro/ui.tsx` | SDK Dialog and AlertDialog. Shared popups use the existing portal context and mount inside Modal. The scroll region is inside the unclipped dialog shell. |
| Aro Tooltip | Tip in `src/aro/ui.tsx` | SDK Tooltip with a focusable trigger, collision padding and Escape dismissal. Shared host tooltip remains at its existing entry points. |
| Switches, checkboxes and option groups | Aro Switch, Checkbox, Segmented and ToggleGroup in `src/aro/ui.tsx` | SDK switch, checkbox, tabs and toggle parts. Actual keyboard Space tested for both state controls. |
| Terminal tabs | `src/app/right-sidebar/terminal-section.tsx` | SDK Tabs, roving focus, named tabs, a related panel and separate close controls. Active terminal ID and persistent PTY host remain authoritative. |
| Progress and separators | `src/aro/ui.tsx` | SDK progress and separator primitives. |
| Chat and tool approvals | `src/components/assistant-ui` and `src/app/chat` | Existing assistant-ui transport, transcript, composer and tool approval actions. Aro presentation is inherited through the shared CSS roles. |
| Modal stacks, command search, file trees, editor, browser and PTY | Host components under `src/components/ui`, `src/app` and Electron | Keep established Radix, cmdk, CodeMirror, xterm, native IPC, virtualized trees and guest-view contracts. No dependency replacements required for visual parity. |
| Live status, task and review surfaces | `src/aro/live.tsx`, TasksBoard, ToolTimeline and ReviewHunks | Session and adapter state drive rendered capabilities. Personal task edits go through the personal task adapter. Agent plan status is read-only here and follows the live session. |

## Removed and replaced

- Inter, Newsreader, DM Sans, Cascadia Code and Monaspace Neon font files were removed after their live references were replaced. Theme-owned compatibility aliases now resolve to Geist Sans, JetBrains Mono or Space Grotesk. Font notices and licenses stay in the tree.
- Duplicate font declarations and the redundant assistant foreground rule were removed. Built-in presets inherit the canonical font roles. Custom theme font overrides are still supported.
- Fixed Obsidian selectors were removed from Transcript, Review, Tasks, Bridge and Browser Preview so the selected root theme controls them. The explicit theme demonstration in the design gallery remains.
- A CSS-only tooltip and the hand-built terminal tab interaction were replaced through the existing wrappers and terminal entry point.
- The `plugins/aro-bots/plugin.tsx` facade was removed. The eager plugin discovery glob had loaded both it and the canonical `hermes-bots/plugin.tsx` under the same plugin ID. The real plugin, persisted ID, runtime settings and actions remain.
- The task board no longer reports dispatch or split success without a corresponding action, invents a zero estimate, or locally overrides session-owned status. The transcript no longer displays a fixed model label or fabricated user initials.
- The production Bridge page retains its real OpenAI-compatible endpoint, configuration, streaming and tool result controls. Synthetic engine selection and its banner are development controls.
- Renderer-owned legacy product labels were migrated across bundled locales, errors and dialogs. Model/provider identities, user content, internal configuration and commands, licenses and prompt defaults remain under their existing contracts.

See the [surface audit](audit-matrix.csv) for active call sites, conditional surfaces and remaining evidence gaps.
