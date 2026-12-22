# ADR 0034: Credential-store reads are redacted, not approval-gated
Status: proposed
Date / Author: 2026-12-11 / scheduled competitor watch (CW-6), awaiting founder review
Context: CW-6 asked whether `terminal` reads of per-user credential stores hit a gate like the file tools.
Verified 2026-12-11 on AroMain 08713875: `detect_dangerous_command` gates none of `cat ~/.ssh/id_*`,
`~/.aws/credentials`, `~/.config/gh/hosts.yml`, `~/.netrc`, `~/.kube/config`, `~/.docker/config.json`.
That is the documented posture (SECURITY.md §3.2: tool-level read restrictions add nothing where shell
is permitted), so a read gate would fight the design. The real guard is output redaction
(`agent/redact.py::redact_terminal_output`, shared with `read_file`), and it leaked: the AWS secret key,
the netrc password, pgpass passwords, docker `auth` and kubeconfig `client-key-data` reached the model
in cleartext (E2E via `terminal_tool` against a temp HOME + HERMES_HOME). Private keys and prefixed
tokens (gh, git-credentials) were already masked.
Decision: classify well-known credential stores as secret-bearing in `_is_secret_file_arg` (so the
assignment pass runs for terminal reads and `read_file`), and add one field pass for the store formats
the assignment pass cannot parse, applied only when the source is classified secret-bearing.
Alternatives considered: (a) add credential-path read patterns to `approval_detection` — rejected,
contradicts SECURITY.md §3.2 and is trivially bypassed (`base64`, `python -c`); (b) blank the whole
output of any credential-store read — rejected, the agent legitimately inspects profile/host names.
Impact: Python core only (`agent/redact.py`); no schema, config, env var, IPC or UI change.
Ordinary files and source dumps are unchanged (asserted). Indirect reads (`sudo cat`, `$(...)`) remain
undetected, as for `.env` today.
Roadmap slot: P17 engineering backlog.
Acceptance: `tests/agent/test_redact.py::...test_credential_store_read_never_returns_raw_secret` and
`tests/tools/test_file_tools.py::...test_read_file_of_credential_store_masks_secret` (red on base, green here).
