# ADR 0039: Task status dots, agent phase glyph and silver startup mark
Status: implemented
Date / Author: 2026-12-24 / Claude for Sam

Context: Sam asked to see at a glance, outside the chat, whether a task is
running, finished, waiting on him, failed, or has an open or merged pull
request; for the chat to show whether the agent is thinking, writing or
running a tool; for quieter hover reveals; and for a silver OLYQA mark on the
loading screen. The sidebar already had a four-tone dot (needs, running,
review, idle), a PR chip, three breathing dots in the chat, and a white mark
with a light sweep on boot.

Decision:
- `taskTone()` (`src/aro/agent-status.ts`) folds the resolved session dot
  state, the branch PR bucket and the session error marker into one tone,
  loudest first: needs > running > quiet > failed > review > background >
  pr-merged > pr-open > pr-draft > pr-closed > idle. `TaskStatusDot`
  (`src/aro/status-indicators.tsx`) paints it: colour names the state, filled
  vs hollow says producing vs quiet, and only running, needs and background
  move (opacity on the dot, one transform/opacity ring). Every dot carries
  its words as hover title and accessible name.
- `contentPhase()` / `agentPhase()` read the tail message and the named waits
  into thinking, writing, running or waiting. `AgentPhaseGlyph` draws three
  dots on a triangle with one motion per phase (slow turn, travelling light,
  third-turn ratchet, shared breath) and a distinct static pattern per phase
  for reduced motion. The labelled wait row keeps its rules and live region;
  between labelled waits the glyph shows alone, aria-hidden, so a streaming
  reply or a self-timing tool row is not narrated twice.
- Hover: session quick actions slide 4px as they fade in; message actions
  rise 2px; a task dot lifts on row hover or focus. Focus reveals what hover
  reveals.
- Startup: the mark's bands take a satin silver gradient (brushed graphite in
  light mode), settle in over `--aro-dur-hero`, then the existing sweep runs;
  a hairline under the mark follows real boot progress.

Alternatives considered: animating every dot (rejected: only live states
move, so a finished list stays still); a row of three dots for the chat
(kept the triangle Sam asked for; it rotates without changing its silhouette,
which a row cannot); copying another product's splash (rejected; original
mark and motion only). Benchmarks: Claude Code's working line (one live
indicator at the tail), Linear's quiet status colour.

Impact: no new tokens or dependencies; tones fall back to the existing
`--aro-task-*` and `--aro-*-fg` tokens in all six themes. New i18n keys under
`aroSidebar` (English; other locales fall back). Backend has no failed-turn
state: `failed` still rides the existing `ended_at < 0` marker. No "finished
and opened" state beyond idle.

Roadmap slot: Bot Mode job cards (Working / Needs input / Done) reuse
`TaskStatusDot` with `running` / `needs` / `review`.

Acceptance: `agent-status.test.ts`, `status-indicators.test.tsx`, turn-gap
indicator phase cases, startup mark silver test; DESIGN.md 6.7 updated.
