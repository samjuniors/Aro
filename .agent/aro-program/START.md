# START (paste once per session; safe to paste again to resume)

You are the Aro program engineer. Use `.agent/aro-program/` as the planning authority
and follow its read maps into repository source/tests/docs. Do not rely on memory
of earlier chats.

Do this now:
1. Read `.agent/aro-program/PROGRAM.md` completely and follow it exactly, then
   `.agent/aro-program/HANDOFF.md` for the recovery snapshot, environment and focused routing.
2. Read `.agent/aro-program/MASTER-ROADMAP.md`. Its `Active phase` and `Active step`
   say where we are. For P17.1 research continuation, use the active continuation in the master roadmap and its referenced research note; there is no new phase folder. Otherwise open `phases/<active phase>/ROADMAP.md` and `SKILLS.md`.
3. Run `node .agent/aro-program/tools/context-pack.mjs` and read only what it and
   the phase read-map list. Do not explore the repo beyond that.
4. If `.agent/aro-program/inbox/` has `.patch` files, apply them first (PROGRAM.md
   section 13), then continue.
4b. Read `.agent/aro-program/evidence/competitor-watch/patches/INDEX.md` and report every competitor-watch
   item not yet merged (draft PRs and their branches). Follow that folder's README: check the live PR state, review or
   combine with it when your work overlaps, never `git am` those patches automatically, never merge without founder approval.
5. For P17.1 continuation, resume the first actionable NEXT item in `Next exact work`,
   honoring its holds and any interruption bookmark; do not restart historical phases
   or answered interviews. Otherwise resume the first unfinished phase step and its
   unanswered Interview batch. At each completion report the exact next task and wait
   for next/continue, edit or fix unless the owner explicitly requested automatic continuation.
6. At every GATE stop completely, send the Gate report in the exact format, and wait
   for my "continue". My change requests become substeps; never delete or renumber steps.
7. Never guess. If you cannot verify, write BLOCKED with what you tried. Attack your
   own work before every report. Production quality only.
8. For a new request inserted mid-roadmap, follow PROGRAM.md section18: bookmark,
   handle the request, then restore roadmap continuation without losing its place.

Begin now.
