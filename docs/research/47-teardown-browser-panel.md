# Browser panel comparison — November 12, 2026

Authorization: Codex Desktop class B, normal UI observation only; Aro class A, source inspection and implementation. No Codex code, assets or private service traffic were inspected.

Scope: browser tabs, toolbar, page tools, interaction feedback and Aro's native/backend boundaries. The owner requested a detailed Codex comparison and implementation in Aro.

Evidence: Codex screenshots/accessibility observations are retained in this chat's Computer Use results. No durable screenshot files were produced. Aro's screen read was denied again after the owner opened its Electron window. Source and verification details are recorded in [the checkpoint](../../evidence/teardown/browser-panel-2026-11-12/checkpoint.md).

| Capability | Codex observation | Aro implementation / boundary | Remaining gap |
| --- | --- | --- | --- |
| Tabs | Rounded selected tab; close, new tab and full-view actions | `preview-tile.tsx` and scoped browser tab CSS retain existing tab ownership | Rendered equivalence unverified |
| Navigation | Back, forward and reload grouped in a capsule | `preview-browser-bar.tsx`; existing webview navigation callbacks | Live guest history/reload unverified |
| Address | Centered rounded field | Editable field; displayed URL persists during navigation; draft survives focus moving to Copy | Native pointer and focus visual QA blocked |
| Annotation | Labeled action beside navigation | Existing annotation flow, active state and comment count preserved | Complete Codex annotation workflow unobserved |
| Page tools | Overflow and external/open actions; extensions action visible | Native console/DevTools, external opening, zoom, capture and viewport presets in page menu | Extensions management missing |
| Zoom | Zoom entry in overflow | Existing Electron guest zoom methods; registered keyboard menu items | Cross-host zoom behavior unverified |
| Device view | Device toolbar entry | Mobile/tablet maximum-width presets and full width | Hardware/user-agent emulation absent |
| Capture | Screenshot entry | Existing `hermesDesktop.capturePreview` IPC, downloadable PNG | Native save flow unverified |
| Find / print | Entries visible | No new implementation | Missing; existing guest print guard remains |
| Data management | Import, autofill, downloads, history, clear-data and settings entries visible | No new implementation | Missing; no privacy settings changed |
| Hover / micro effects | Complete hover coverage not observed | Shared hover/focus tokens, inline copy reveal and shared menu transitions | Codex timings and visual equivalence unknown |
| Motion | No timings measured | Aro fast/base tokens: 100/160 ms; reduced motion disables toolbar/menu motion | Not a measured Codex motion match |
| Backend | Private implementation unknown | Electron owns guest/native actions; renderer owns presentation; existing gateway owns sessions/tools | Private-backend parity cannot be claimed |

Clean-room behavior: group navigation, keep the current/pending address readable and editable, disclose page tools in one menu, preserve annotation and tab ownership, keep keyboard focus visible, and provide reduced motion. Page zoom must not scale the app shell. Device preset labels describe presets rather than promise a width a narrow pane cannot provide.

Startup finding: the development branch selected the checkout's Python 3.11 venv while bootstrap activated a PM generation built for Python 3.14. This reproduced the log's missing native `pydantic_core` import. Both source startup branches now prefer their validated installation launcher, retaining explicit developer interpreter precedence and legacy venv fallback. The launcher and native dependency imports pass under Python 3.14.

Decision: adapt the observed browser chrome through Aro's existing primitives and bridge, recorded in [ADR0027](../adr/0027-browser-panel-adaptation.md). This is partial implementation; exact/full parity remains unfinished. No unobserved menus or protected backend behavior are inferred.

Acceptance status: 107 selected tests, full typecheck, scoped lint, the mechanical detector and production compilation passed. The live desktop log confirms backend readiness. Visual, native interaction, long/localized content and narrow-pane checks require authorized Computer Use access to Electron. Browser Use access to the rehearsal origin was also denied. Neither denial was bypassed. The old packaged executable was not replaced.
