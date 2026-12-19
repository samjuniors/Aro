# OLYQA live desktop parity audit

Updated: 2026-10-27. Branch: `codex/chatgpt-live-parity`, based on `AroMain`
(`6bad477664`). The requested `ARomain` spelling corresponds to the existing
`AroMain` branch; `main` was not used. Existing staged and unstaged work was
retained. This report is a coverage ledger, not a claim of complete parity.

## Reference and architecture

The live reference is the installed application named **ChatGPT**, app id
`OpenAI.Codex_2p2nqsd0c76g0!App`, in Codex mode. The live OLYQA target is the
Electron development app at `http://127.0.0.1:5174`. The comparison includes
restored 960px windows, maximized 1920×1032 desktop windows and the reference's
1920×1080 native F11 mode in both applications, plus 760×620 compact windows.
Screenshots support the observations; they do not
establish frame timings or hidden behavior.

Electron retains ownership of native windows, filesystem and Git. React and
nanostores retain presentation state. The existing shared JSON-RPC client and
`tui_gateway` retain sessions, streaming, tools, model routing and persistence.
No backend protocol, authentication flow, agent prompt, provider configuration,
MCP capability, or voice service was replaced for visual parity.

## Audit matrix

“Live” means directly inspected in the running app. “Prior live” refers to the
preceding comparison in this same task. “Tests” are supporting evidence, not a
substitute for live interaction. Unverified rows remain open.

| Surface/state | Reference evidence | OLYQA correction or result | Verification/status |
| --- | --- | --- | --- |
| Native titlebar and app rail | 44px top toolbar, 52px rail, native caption buttons | Shared Codex shell geometry; native caption ink follows painted chrome | Live dark/light; restored and maximized |
| Native fullscreen | View → Toggle Full Screen, F11; native captions disappear | Added fullscreen action to existing sender-scoped window-controls IPC; F11 and View use the same action | Live entry to 1920×1080 and return to original 960×826; native contract test passes |
| Dark palette | Appearance exposes background `#181818`, foreground `#FFFFFF` | Central Codex surface tokens; opaque reading canvas with neutral composer/panels | Live |
| Light palette | Appearance exposes background `#FFFFFF`, foreground `#1A1C1F`; shell and menus repaint | Removed forced-dark mode; explicit light seed and shared CSS palette; native tint and boot appearance follow mode | Live fresh/active/settings; dark→light→dark regression passes |
| System mode | Reference offers System, Light, Dark | Existing media-query and mode persistence retained; peer-window storage updates now refresh mode | Automated theme coverage; OS-theme transition not changed live |
| Typography | Reference UI font is System; compact labels and reading text | Native system text stack, 13px chat/menu text, 22px prose line height; 16px root rem baseline prevents undersized inherited controls | Live |
| Sidebar projects/recents | Collapsible project groups, selected chat, scrolling | Existing real project/session stores retained; compact row rhythm and selected/focus styling | Live; prior live new-session navigation |
| Sidebar width | Reference sidebar is independently resizable | OLYQA sidebar retains its resizable width; default 238px | Prior live; no forced reference user width |
| Profile menu | Compact bottom-rail menu with identity, usage, settings, help | Real OLYQA profile identity, management, billing, settings and shortcuts; no fabricated account/logout | Live; route/profile invariant test |
| File/Edit/View/Help | Reference native-style menus, including fullscreen and many commands | Working OLYQA destinations; View offers fullscreen; real Radix menubar with arrow navigation | Live View→Right→Help and Escape; keyboard/native-dispatch test passes. Reference has more commands |
| Fresh chat | Centered heading and project strip over composer | Same 736px composer and reading measure as active chat | Live light; prior live dark |
| Project attachment picker | Searchable project list and creation | Existing real picker supports default workspace, saved OLYQA project, creation | Live picker open/dismiss; prior live project attachment |
| Project create/trust | Existing OLYQA has real folder-trust flow | Preserved existing implementation | Not repeated in this round; no trust settings changed |
| Composer empty/filled | Placeholder yields to text; send becomes enabled | Existing editor, draft, input and submit pipeline retained | Live real input and submit |
| Composer growth | Multiline prompt expands while controls remain anchored | Rem sizing corrected; controls retain their existing backend bindings | Live multiline prompt |
| Composer while scrolled up | Reference keeps composer usable | Codex no longer fades the input/controls to 30%; under 400px chat width, model metadata compacts before attachments can be squeezed out | Live 760×620 chat/tools; composer controls tests |
| Attachment menu | Reference uses readable compact menu rows | Shared dropdown/select/popover font and radius; minimum 30px menu rows | Live menu before/after; file upload not performed |
| Model/effort selector | Compact model and effort controls | Existing OLYQA live-session model route preserved; narrow labels capped | Prior live; provider/model not changed for this audit |
| Active conversation | Right user bubbles, unadorned assistant text | Same canvas/measure as fresh chat; removed stale competing blue-bubble shadow rule | Live light; prior live dark |
| Assistant actions | Reference actions remain below the reply at its left edge | Shared footer/action slots; Codex aligns actions left and keeps them discoverable | Live completed responses; branch/retry/read-aloud remain available |
| Pinned summary | Floating project/change card in wide view | Measured summary height above narrow transcript; independent wide gutter card | Prior live; summary tests |
| Scrollbars and long chat | Independent thin chat/sidebar scrollbars | Theme-aware scroll thumb; stable transcript gutter | Live long conversation; prior live half/maximized scrolling |
| Prompt pinning during long replies | Reference prompt scrolls away while later reply content stays readable | Codex user rows use normal flow; full prompt text remains readable and sticky-only reply clipping is disabled | Live reference long task and OLYQA rich reply, including 760×620 code scrolling |
| Loading and generation | Reference shows running state and Stop control | OLYQA real backend shows loading status and Stop; completed reply returns Send state | Live real request with existing Solar session |
| Markdown/table/list/code | Reference supports rich responses | Real backend response rendered heading, semantic two-column table, list and highlighted JS code with Copy/Run controls | Live OLYQA; overflow/media regression tests; equivalent reference content comparison remains open |
| Code execution | OLYQA offers Run in terminal | Existing capability retained | Not executed; visual audit does not require running generated code |
| Streaming cancellation/retry | Controls visible during relevant states | Existing cancellation, queue and recovery paths retained | Streaming/composer tests; cancellation not repeated live this round |
| Errors | Existing earlier chat showed provider credit error | Real recovery surface retained | Prior live; no artificial credential/network failure induced |
| Right workspace open/close | Reference tabs and adjacent tool area | Neutral launcher/tabstrip; responsive tools grid; no remount on expand | Prior live; panel tests |
| Workspace expanded/Escape | Reference expands tool work area | Existing top-layer expansion fix retains the same tool DOM and draft; Escape restores column | Prior live; draft-preservation test |
| Half-width chat + tools | Must retain usable chat and tool area | Below 1100px temporarily folds sidebar and caps tools to half available width; user divider choice wins | Prior live 960px; real-store tests |
| Changes and Git | Reference exposes real changed files/diffs | Focused workspace refresh and Windows pager/editor env fix; selected diff no longer squeezed | Prior live real Git; three current native fixture tests blocked by python3 environment |
| Settings shell | Full-page settings with independent navigation/content scrolling | Full-page Codex surface, persistent nav, centered reading column; exact 760px split/dropdown boundary synchronized | Live 760×620 and 960px light/dark; prior live maximized |
| Settings controls | Compact native switches, menus and search | Shared switch geometry and readable menu baseline | Live appearance; other settings pages not exhaustively exercised |
| Menus keyboard/focus/Escape | Reference supports keyboard dismissal and visible selection | Existing Radix focus restoration retained; sidebar visible keyboard outline | Live dismissals/typing; profile route tests; complete keyboard audit open |
| Motion | Reference panel/menu transitions observed | Existing brief pane entry and summary opacity transitions respect reduced motion | Visually observed; exact duration/easing/frame-rate parity not measured |
| Voice/media | Reference exposes dictation and voice chat | Existing OLYQA dictation, read-aloud, voice services and media rendering retained | Media tests; live microphone/audio round-trip not performed |
| Conversation rename/archive/delete | Reference exposes these actions | Existing OLYQA session management retained | No destructive actions performed; complete workflow parity open |
| Scheduled page | Reference uses full work surface with folders/list and empty-state suggestions | Shared OverlayView route pages now use the Codex work surface rather than a blurred floating card | Live reference and OLYQA empty states at 760×620; creation not submitted |
| Skills/plugins page | Reference uses full-page Customize navigation, search and directory | OLYQA capability route gets full work surface with its real skills, toolsets, connectors and plugins; embedded forms keep their original placement | Live 77 installed skills; route/embedded draft-preservation test. External Skills Hub iframe shows a browser network error; detailed subpage parity remains open |
| Search, library, integrations and OLYQA-specific pages | Reference destinations visible in navigation | Real OLYQA destinations retained | Not yet fully compared page by page |

## Corrections in this continuation

- Codex Light now repaints shell, reading surfaces, menus, settings and native
  chrome rather than leaving a dark shell under a Light selection.
- Both seed palettes and CSS surface roles are centralized. Theme change also
  updates translucency appearance, boot color scheme and peer-window mode state.
- Root rem sizing no longer shrinks inherited menu controls. Shared menu and
  tooltip styling covers attachments, projects, models and navigation.
- Assistant action rows align under the reply and remain discoverable.
- Removed an older, more-specific user-bubble rule that reintroduced a dark
  shadow over the newer flat conversation treatment.
- Added true native fullscreen through the existing sender-resolved window
  action channel. No second window-control transport or browser fullscreen
  emulation was introduced.
- Application menus use one real menubar for horizontal keyboard navigation.
  Their portal stays above full-page content.
- Route overlays and the standalone capabilities page share the full work
  surface. Existing tools stay mounted behind the route; embedded capabilities
  remain embedded and other themes retain their existing placement.
- Exact-width Settings reflow and compact attachment/model layout were checked
  at 760×620. Scrolling up no longer makes the composer appear disabled.
- Long-chat comparison confirmed that Codex prompts should scroll away rather
  than cover reply content. Other OLYQA presets keep their pinned-prompt behavior.

## Validation

- Broader focused run: **122 passed, 3 failed** across 13 files. The three
  failures are in the existing native Git fixtures invoking `python3`, which
  resolves to the Windows Store alias. The installed `python` interpreter is
  available; the test failure occurs before those fixtures exercise Git.
- Final consolidated regression run: **78 passed** across 13 files, including
  native fullscreen, theme switching, menubar keyboard dispatch, capability
  routes, embedded forms, workspace drafts, streaming and composer controls.
- Renderer and Electron TypeScript checks pass.
- Changed native-window modules, navigation and appearance test pass focused
  ESLint. No whole-repository lint claim is made.
- Live OLYQA backend request completed in the existing Solar session and produced
  semantic Markdown/table/list/code content. Draft was empty before native reload.
- The new reply survived the native app reload. Both apps entered true native
  fullscreen and returned to their restored window size. OLYQA's original System
  appearance preference was restored after explicit light/dark testing.
- No dependencies, backend services, credentials or model defaults were changed.

## Remaining evidence required for complete parity

The matrix explicitly leaves full page-by-page navigation coverage, exact
animation timing, broad keyboard/accessibility checks, live voice, attachment
upload/drop, destructive conversation management, more viewport heights and
minimum-width behavior open. Subscription/account-specific reference features
must be mapped to OLYQA's real capabilities, not represented by inert controls.
Complete parity is not established by the work recorded here.

## 27 October follow-up: pinned summary, titlebar and sidebar

Compared the running ChatGPT/Codex app with OLYQA at 1920×1032 and restored
760×620. The reference's summary uses a compact 300px neutral card with 13px
rows, 16px icons, real Changes, Background processes and Sources sections.
Its reference chat content was inspected as evidence, never copied into OLYQA.

- Replaced global-message activity and permanent placeholder PR/context rows
  with per-session messages, persisted attachment references, actual process
  registry items, todos, goals, subagents and known branch pull requests.
  Existing backend feeds supply these values; no backend schema change needed.
- Process rows open their actual read-only process terminal. Source rows use
  the existing backend-aware preview resolver and keep session ownership.
  Assistant prose does not invent source attachments. Empty sessions show an
  honest empty state.
- Added animated, keyboard-safe summary and Sources disclosures, reduced-motion
  support, compact counts, terminal/context actions and existing visibility
  preferences. Preserved workspace-width visibility rules.
- Matched titlebar control order, folder glyph, typography and spacing; corrected
  workspace pressed state and live runtime subagent counts.
- Added sidebar hover pin/archive controls, diagonal pin/unpin glyphs and real
  running-turn indicators. Pins use stable conversation lineage ids across
  compression. Tested live pin/unpin round trip and restored original state.
- Validation: 52 tests across seven focused files pass; renderer TypeScript and
  focused ESLint pass. Tests include A → B → A activity isolation, user-only
  deduplicated sources, accessible disclosure state and pinning after id rotation.

Live OLYQA validation used the saved Solar chat: real Git counts appeared without
an invented PR or source list. Source disclosure, multi-session activity and
compression rotation were exercised in store integration tests. Exact motion
frame timing and every backend process/PR state have not been verified live.

## 27 October follow-up: summary overlay and scroll geometry

Live comparison confirmed that ChatGPT's summary overlays the chat and stays
fixed while its transcript scrolls. Opening it does not reserve a block above
the chat. Removed OLYQA's narrow-pane height/margin reservation and its card-size
measurement hook. Visibility now uses one slide/fade state with inert hidden
controls, without the competing Tailwind scale/translation effects. Removed the
card's cross button; the header toggle remains the single visibility control.

The Codex chat scrollbar now ends above the measured composer footprint. Its
custom narrow thumb has no native arrow buttons and uses the existing light/dark
color token. Card and sidebar scroll independently without propagating wheel
scroll into surrounding surfaces. Removed the arbitrary 240px narrow-pane card
cap, retaining the viewport-relative maximum for genuinely long summaries.

Removed the redundant folder beside the Projects section heading. Projects and
Pinned use sentence-case 13px labels, trailing disclosure arrows and quiet counts.
Actual project rows keep one neutral 16px folder matching the reference; project
names, chat rows and Recents now align to the same sidebar grid. Project utilities
reveal on hover/focus. Chat grouping and backend data remain authoritative.

Validation: 57 tests pass across summary, titlebar, sidebar, session scrolling and
composer resize restoration; renderer TypeScript and focused ESLint pass. Live
checks covered maximized and restored/split layouts, toggle placement, independent
scrollbars and absence of the close icon. Exact frame-by-frame animation timing
has not been measured.
