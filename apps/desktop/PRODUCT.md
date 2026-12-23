# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Software engineers, developers, and researchers executing autonomous coding, terminal tasks, and AI workflows locally on their workstations.

## Product Purpose

OLYQA Desktop provides a high-performance, local-first graphical desktop application for interacting with OLYQA Agent. It gives developers full visibility and control over autonomous multi-turn coding sessions, background terminal commands, file diffs, tool execution, and subagent fleets without sacrificing developer ergonomics or screen density.

## Positioning

A sovereign, local-first desktop agent environment with full filesystem, terminal, and browser capabilities, designed around strict prompt-caching economics and profile isolation—distinguished from cloud-locked or closed-sandbox AI assistants.

## Operating Context

- Developer workstations running macOS, Linux, or Windows with local project checkouts.
- Multi-repository workspaces with active git branches, background build/test processes, and language toolchains.
- High-density multi-panel workflows: side-by-side chat scroller, pinned task summaries, workspace file trees, and terminal outputs.

## Capabilities and Constraints

- **Multi-Panel Workspace**: Resizable workspace panel, dynamic overview/pinned summary panel, and session chat timeline.
- **Agent Orchestration**: Real-time streaming tool calls, background process monitoring, subagent delegation, and diff inspection.
- **Theming & Layout**: Theme presets including Codex theme preset designed for clean IDE integration and minimal cognitive load.
- **Prompt Cache Invariant**: Prompt caching is sacred; context prefixes, active tool definitions, and system prompts must remain stable across turns.
- **Architectural Waist**: Core agent logic is kept narrow; capabilities are extended via skills, MCP servers, and session-scoped toolsets.
- **Profile Isolation**: Multiple profiles with isolated homes, configurations, and secrets without cross-profile contamination.

## Brand Commitments

- **Identity**: Branded as OLYQA (OLYQA Agent, OLYQA Desktop, OLYQA CLI).
- **Tone & Ergonomics**: Dense, distraction-free, responsive IDE-grade UI with smooth animations, clear state transitions, and zero visual clutter.

## Evidence on Hand

- Runnable Electron + React application in `apps/desktop` with passing Vitest test suite and TypeScript validation.
- Architectural guidelines and invariant definitions in root [AGENTS.md](file:///e:/Projects/SamjuniorsProducts/Aro/AGENTS.md).
- Visual references from active user sessions and attached Codex desktop reference screenshots.

## Product Principles

1. **Local-First & Sovereign**: Execution, state, and credentials belong to the developer's local environment.
2. **Sacred Cache Economics**: Context stability is protected to ensure fast responses and predictable token costs.
3. **Narrow Core, Rich Edges**: Keep the core agent loop lean; surface capabilities through modular skills, toolsets, and MCP servers.
4. **Real State Over Simulation**: UI panels, background tasks, and summaries bind directly to live runtime data.
5. **Ergonomic Density**: Maximize visual real estate for code and agent reasoning while keeping navigation accessible and intuitive.
