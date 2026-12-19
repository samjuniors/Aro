/** The thread a `kanban_create` tool call started, read from its args and
 *  JSON result. Null until the result says it worked. */
export function threadFromCreateCall(args: unknown, result: unknown): null | { id: string; title: string } {
  let parsed: unknown = result

  if (typeof result === 'string') {
    try {
      parsed = JSON.parse(result)
    } catch {
      return null
    }
  }

  const out = parsed as { ok?: unknown; task_id?: unknown } | null
  const title = (args as { title?: unknown } | null)?.title

  if (!out || out.ok !== true || typeof out.task_id !== 'string' || !out.task_id) {
    return null
  }

  return { id: out.task_id, title: typeof title === 'string' && title.trim() ? title.trim() : out.task_id }
}
