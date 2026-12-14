"""Plan mode: an approval mode that lets the agent read and plan but not change anything.

``approvals.mode: plan`` is enforced at tool dispatch (``aro_cli.plugins._dispatch_pre_tool_call_hooks``, which every dispatch path calls),
not by the prompt: a tool that is not on the read-only list below is refused with a message the
model can act on. The list is an allowlist, so a new or plugin tool is refused until someone
decides it only reads. The one write allowed is the plan itself, a markdown file under
``.aro/plans/`` (the path ``/plan`` tells the agent to use); ``.hermes/plans/`` is still
accepted so workspaces with plans from before the rename keep working.

The refusal is a tool result, so the system prompt and tool schema stay byte-stable and the
prompt cache survives switching modes mid-conversation.
"""

from __future__ import annotations

from pathlib import PurePath
from typing import Any, Mapping, Optional

PLAN_MODE = "plan"

# Tools that only read: files, search, the web, the browser's view of a page, skills, and
# read-only listings. Anything that writes, runs, sends, clicks or types is absent on purpose.
READ_ONLY_TOOLS = frozenset({
    "read_file", "search_files",
    "web_search", "web_extract",
    "vision_analyze",
    "skills_list", "skill_view",
    "browser_navigate", "browser_snapshot", "browser_scroll", "browser_back",
    "browser_get_images", "browser_vision", "browser_console",
    "clarify",
    "kanban_show", "kanban_list", "kanban_attachments",
    "ha_list_entities", "ha_get_state", "ha_list_services",
})

_PLAN_WRITE_TOOLS = frozenset({"write_file", "patch"})


def is_plan_file(path: Any) -> bool:
    """True for a markdown file directly under ``.aro/plans`` or legacy ``.hermes/plans`` (no ``..``)."""
    if not isinstance(path, str) or not path.strip():
        return False
    parts = PurePath(path.strip().replace("\\", "/")).parts
    if ".." in parts or len(parts) < 3 or not parts[-1].lower().endswith(".md"):
        return False
    return parts[-3] in (".aro", ".hermes") and parts[-2] == "plans"


def plan_mode_block(function_name: str, function_args: Mapping[str, Any], mode: str) -> Optional[str]:
    """The refusal message for *function_name* under approval *mode*, or None to let it run."""
    if mode != PLAN_MODE or function_name in READ_ONLY_TOOLS:
        return None
    if function_name in _PLAN_WRITE_TOOLS and is_plan_file(function_args.get("path")):
        return None
    return (
        f"Plan mode is on, so `{function_name}` was not run: only reading and searching are allowed. "
        "Finish the plan instead: save it as markdown under `.aro/plans/` and reply with a short "
        "summary. The user switches out of plan mode to approve it; do not retry this tool until then."
    )


def plan_mode_turn_note(mode: str) -> str:
    """The per-turn model note for plan mode ("" otherwise); prepended to the model input, never the prompt."""
    if mode != PLAN_MODE:
        return ""
    from agent.plan_prompt import _PLAN_CRAFT, _PLAN_MODE_RULES
    return ("[Plan mode is on: tools that change files, run commands or act externally are refused.]\n\n"
            + _PLAN_MODE_RULES + "\n" + _PLAN_CRAFT)
