# Aro / installed Codex parity audit — 2026-11-14

## Desktop typography and workspace switching — 2026-11-17

| Surface | Finding | Change |
| --- | --- | --- |
| Window chrome and left sidebar | Opening Bots replaced the Sessions panel and removed the only switch. The pane switch also left hidden panes hidden. | Added a persistent switch in the navigation rail and in the alternate layout's titlebar. The checked menu item follows the active pane. Choosing a workspace restores its pane. |
| Sessions and Bots | The Bots title used the same small, tracked uppercase style as metadata. Chat history also used that style for its section label, search field, and timestamps. | Aligned the Aro and Aro Bots headers on the same sidebar grid. Chat history now uses the shared menu label, readable row labels, and tabular timestamps. |
| Settings and Browser | Settings titles and bodies used different horizontal insets. Browser had its own larger title size. | Matched the content and heading insets and made Browser follow the shared title. Secondary headings, explanatory copy, and narrow rows now use consistent sizes and wrapping. |
| Workspace launcher and Sources | Tool headings and rows used inconsistent sizes and offsets. Long tool labels could overflow. | Gave Tools, Suggested, and Open pages real headings. Aligned their rows and used the same text size for tool labels and sources. |
| Chats, scheduled jobs, profiles, capabilities, and artifacts | Some views had only breadcrumbs, tabs, or a small toolbar label to identify the page. | Added visible page headings where missing and standardized the shared panel header. |

Verified directly in Windows Electron by switching Aro → Aro Bots → Aro and
inspecting Home, the sidebar, the mode menu, and the workspace launcher.
The built-app test confirms keyboard switching with the sidebar collapsed and
at 600 px, matches the 24 px Settings title across Overview and Browser, measures
heading and content alignment at 720 and 1,280 px, and opens Chats, Scheduled
jobs, Capabilities, and Artifacts. A separate keyboard regression checks
restoration of a hidden Bots pane. Live provider sessions, populated third-party
connectors, native permission dialogs, and exhaustive theme and locale coverage
remain outside this pass.

## Browser and Sources follow-up — 2026-11-17

- Browser settings now exposes the existing external link preference and
  a device preference for showing the full URL. With the latter off, the
  field shows the host at rest, and editing or copying still uses the full URL.
- Browser options adds Find in page for the embedded page and puts the zoom
  controls on the same row as their label. An isolated Electron guest returned
  two matches and stepped forward and backward through them.
- Sources links to Aro's connector manager. Attaching or managing a source
  connector directly in the Sources panel remains open.
- Full browsing history, downloads management, clearing browsing data,
  autofill, and extension management remain open. The wider shell, chat, and
  motion comparisons in the surface plan also remain open.

## Browser settings and tab chrome

The Browser settings entry now lands on one page with separate cards for
profile and network controls. The existing Browser profile and Local & private
URLs links still open their respective subsets, including settings search
links. In Charcoal, the page uses the recorded heading scale and round cards,
workspace tabs and the docked Files tab use the browser strip height, and the
browser menu uses the recorded width and row spacing. Windows Electron showed
the combined settings page with both cards. Existing settings tests and desktop
typecheck passed. Codex browsing history management, autofill, extensions, and
connector actions are outside this pass.

## Workspace panel follow-up

- **More tools → Browser** now selects a browser in the workspace column.
  Verified in Windows Electron after reproducing the separate split there.
- The pinned summary's **View all** opens a Sources tab that lists the
  current chat's attachments and references. Covered by a workspace test.
- **Browser settings** opens Aro's existing Browser profile configuration
  from the browser menu. Verified in Windows Electron.
- The remaining visual differences include tab-strip chrome, the Browser
  settings layout and controls, source connector actions, and motion timing.

## Recording follow-up

The supplied 1920×1080 Windows recording runs 2:23.6. The walkthrough shows
the project welcome and sidebar hover, the workspace launcher and Browser
menu (00:12–00:24), Browser settings (around 00:28), tab and panel navigation
(00:48–01:32), sources, More tools, and split/fullscreen behavior
(01:36–02:04). The recording is a design reference. Visible project names,
suggestions, conversation text, and URLs are account data.

At 00:18 and 01:48 the workspace toolbar uses round controls and a centered
address field, above a two-column grid of 40px controls with 4px vertical
and 16px horizontal gaps. The active browser tab is 32px tall. More tools
opens a popup, leaving Suggested and the underlying page in place. The
browser menu exposes a device submenu. At narrow widths the tool grid
becomes one column. These observations guide the next implementation pass.

Implementation order for the captured browser surface:

1. Match the launcher toolbar, grid, and popup behavior with existing menu
   primitives and route each item to the Aro action it represents.
2. Replace sample content with the renderer's open browser tabs and real
   tool shortcuts. Keep labels free of captured account data.
3. Map the device submenu to Aro's existing full, mobile, and tablet viewports.
4. Validate the live workspace and record remaining browser settings, sources,
   and motion gaps separately from verified behavior.

The launcher now uses a popup for More tools, round navigation controls and
address field in Charcoal, and a tool grid that adapts to panel width. Suggested
links open Aro tools, and Open pages lists real docked browser tabs. The browser's
Device preview menu opens a submenu wired to the existing viewport controls.

Validation passed with 46 tests across the launcher, browser toolbar, and browser
navigation, desktop typecheck, and scoped ESLint. A disposable Windows Electron
session exercised the launcher and popup in Light and Charcoal, Escape dismissal,
opening a Browser tab from the menu, and switching to Mobile preview. The
reference uses a single workspace panel for browser tabs. Aro can currently open
a browser split beside an existing launcher, which remains a layout gap along
with the Browser settings page, sources panel, and animation timing.

Status: partial audit; full visual parity is NOT verified.

## Implementation brief

Audit the actual Aro desktop workspace and installed Codex app. Treat observed
Codex screens as the reference for layout, typography, colors, spacing, icons,
hover/focus/pressed states, menus, panels, and motion. Map those surfaces to Aro's
existing capabilities, retaining Aro branding and backend ownership. Produce a
screen/state inventory before changing presentation. Extend existing components
and tokens; preserve profile scope, conversation caching, unsent drafts, live
panes, and existing uncommitted changes. Validate interactions and rendered
results, not just component snapshots. Mark unobserved reference states pending;
do not invent Codex behavior or claim exact parity from an approximation.

## Current evidence

- Git initially reported 23 modified tracked desktop files plus untracked
  `apps/desktop/src/aro/charcoal.css`. These changes are pre-existing.
- Running Aro exposes the renderer at 127.0.0.1:5174. Its active conversation,
  project sidebar, composer, workspace tabs, New Tab tool launcher, and expanded
  tool list were inspected through Windows accessibility and screenshots.
- Initial Aro screenshot requests incorrectly showed the foreground Codex window;
  those captures were rejected as Aro evidence. Raising Aro produced the correct
  Aro screenshot. Captures were displayed in the chat, not saved as audit assets.
- Read-only accessibility inspection of installed Codex confirms its current
  navigation, project/chat lists, chat toolbar, composer, and summary card.
- Codex menu, settings, hover, and animation captures remain unavailable in this
  run. The Computer Use skill forbids automating the ChatGPT desktop UI, which is
  the installed window identity. A user-provided recording/screenshots can supply
  the missing reference states. Current-screen access is not a complete audit.

## Findings

1. Aro already has the overall rail/sidebar/chat/workspace architecture. Replacing
   the shell would duplicate working infrastructure and risk persisted pane state.
2. Pane context-menu labels stringify React titles and announce `[object Object]`.
   The renderer already provides `tabText`, so use that text resolver for labels.
3. The launcher ellipsis expands additional tools rather than opening a menu.
   Source includes `aria-expanded`; the Windows accessibility output omits it.
   Treat the missing capture state as an adapter limitation, not a proven DOM bug.
4. Aro's existing theme, composer, and browser work must be reviewed as the current
   baseline. None of that pre-existing work is attributed to this audit.
5. Exact font metrics, color values, motion timings, and all submenu behavior have
   not been measured. Screenshots alone cannot establish accessibility compliance.

## Surface mapping and execution plan

| Order | Codex reference surface | Aro implementation home | Work / acceptance |
| --- | --- | --- | --- |
| 1 | Window chrome, activity rail, canvas | `src/aro/AroTitlebar.tsx`, `CodexNavigation.tsx`, `charcoal.css`, `host-theme.css` | Match captured viewport geometry and theme; preserve native window controls. |
| 2 | Projects, Recents, row menus, search | `src/aro/AroSidebar.tsx`, existing session/project stores | Compare expanded/collapsed/selected/hover/focus states; retain real project and session actions. |
| 3 | Chat header, transcript, composer | `src/app/chat/session-header.tsx`, `composer/`, `src/components/chat/` | Compare empty/active/streaming/error/approval states and narrow panes; preserve drafts and backend model selection. |
| 4 | Workspace tabs, browser, files, terminal, changes | `src/app/right-sidebar/`, `src/app/chat/right-rail/`, `src/components/pane-shell/` | Inspect menus and resizing; use real existing tools; keep stateful panes alive. |
| 5 | Settings, dialogs, pickers | `src/app/settings/`, `src/components/ui/` | Inventory every reachable category; map reference controls to actual Aro settings, including loading/error/disabled states. |
| 6 | Scheduled tasks, library/plugins and Aro equivalents | Existing registered routes and capability adapters | Map semantics before icons; do not pretend unavailable Codex services exist in Aro. |
| 7 | Shared interactions | Existing motion tokens, menu/button/tooltip primitives | Verify keyboard ownership, Escape, focus restoration, reduced motion, hover without layout shift, and resize/streaming performance. |

For each row: capture source and Aro at matching viewport/state, record measured
differences, implement through the existing shared primitive, run affected Vitest
tests and type checks, then compare rendered results again. Record separate
observed, implemented, tested, and visually verified statuses. All rows currently
remain pending complete reference capture; this is not a completed clone.

## Bounded implementation in this run

Use the existing plain-text pane-title resolver for accessible zone labels.
Regression test covers a rich React title paired with its textual equivalent.
No backend, profile, credentials, prompt state, or session data changes.

Validation: regression failed before the fix with `[object Object]`, then all 10
tests in `tree-group.test.tsx` passed. Full `npm run typecheck`, scoped ESLint on
both changed TSX files, and `git diff --check` passed. Live Aro accessibility
inspection after hot reload reports `Zone options for Sessions` and `Zone options
for Files`, confirming the production path uses the corrected text resolver.
Full parity implementation remains pending the missing Codex reference states.
