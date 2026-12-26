# OLYQA CLI Reference

Live sources when anything looks stale: `olyqa --help`, `olyqa <command> --help`,
https://github.com/samjuniors/OLYQA/blob/OLYQA/website/docs/reference/cli-commands.md

### Global Flags

```
hermes [flags] [command]        (no subcommand = interactive chat)

  --version, -V             Show version
  -z, --oneshot PROMPT      One-shot: print ONLY the final response (for scripts/pipes)
  -m MODEL  --provider P    Model/provider override for this invocation
  -t, --toolsets LIST       Comma-separated toolsets for this invocation
  --resume, -r SESSION      Resume session by ID or title
  --continue, -c [NAME]     Resume by name, or most recent session
  --worktree, -w            Isolated git worktree mode (parallel agents)
  --skills, -s SKILL        Preload skills (comma-separate or repeat)
  --profile, -p NAME        Use a named profile
  --yolo                    Skip dangerous command approval
  --tui / --cli             Force the Ink TUI / classic REPL
  --ignore-rules            Skip AGENTS.md/SOUL.md/memory/skill injection
  --safe-mode               Disable ALL customizations (troubleshooting)
  --pass-session-id         Include session ID in system prompt
```

### Chat

```
olyqa chat [flags]
  -q, --query TEXT          Single query, non-interactive
  --image PATH              Attach a local image to a single query
  -Q, --quiet               Suppress banner, spinner, tool previews
  --checkpoints             Enable filesystem checkpoints (/rollback)
  --max-turns N             Cap tool-calling iterations
  --source TAG              Session source tag (default: cli)
```
(plus the global flags above)

### Configuration

```
olyqa setup [section]      Wizard (model|tts|terminal|gateway|tools|agent)
olyqa model                Interactive model/provider picker
olyqa fallback [add|remove|list]  Fallback provider chain
olyqa config [show|edit|get|set|unset|path|env-path|check|migrate]
olyqa login / logout       OAuth sign-in / clear stored auth
olyqa doctor [--fix]       Check dependencies and config
olyqa status [--full]      Component summary (--full: every section)
```

### Tools & Skills

```
olyqa tools [list|enable NAME|disable NAME]   Per-platform toolsets (curses UI with no args)

olyqa skills list|browse|search QUERY|inspect ID
olyqa skills install ID    Hub identifier OR a direct https://…/SKILL.md URL
olyqa skills config        Enable/disable skills per platform
olyqa skills check|update|uninstall|publish PATH
olyqa skills tap add REPO  Add a GitHub repo as a skill source
olyqa bundles              Skill bundles (one /<name> alias loads several skills)
```

### MCP Servers

```
olyqa mcp add NAME (--url or --command) | remove | list | test NAME
olyqa mcp catalog | install NAME     Curated catalog install
olyqa mcp configure NAME             Toggle tool selection
olyqa mcp serve                      Run OLYQA as an MCP server
```
Details (transport, tool discovery, catalog): `references/native-mcp.md`.

### Gateway (Messaging Platforms)

```
olyqa gateway run|install|start|stop|restart|status|setup
```

20+ platforms: Telegram, Discord, Slack, WhatsApp (Baileys + Business Cloud API), iMessage (Photon — `hermes photon setup`), Signal, Email, SMS, Matrix, Mattermost, Teams, LINE, SimpleX, ntfy, Google Chat, Home Assistant, DingTalk, Feishu, WeCom, Weixin, API Server, Webhooks. Open WebUI connects via the API Server adapter. Most adapters ship under `plugins/platforms/`.
Docs: https://github.com/samjuniors/OLYQA/blob/OLYQA/website/docs/user-guide/messaging/index.md

### Sessions

```
olyqa sessions list|browse|rename ID TITLE|delete ID|export OUT|prune|stats
```

### Cron / Webhooks

```
olyqa cron list|create SCHED|edit ID|pause|resume|run ID|remove|status
    Schedules: '30m', 'every 2h', '0 9 * * *', ISO timestamp
olyqa webhook subscribe NAME|list|remove NAME|test NAME
```
Webhook payloads/routes: `references/webhooks.md`.

### Profiles

```
olyqa profile list|create NAME (--clone|--clone-all|--clone-from)|use|show|delete
olyqa profile rename A B | alias NAME | export NAME | import FILE
olyqa profile migrate-identity A B   Retry a completed rename's session/routing identity migration
```

### Credentials & Pools

```
olyqa auth                 Interactive credential manager
olyqa auth add [PROVIDER]  Add OAuth or API-key credential (nous, openai-codex, qwen-oauth, …)
olyqa auth list|remove P IDX|reset PROVIDER|status
```
Multiple credentials per provider form a pool that rotates automatically and skips exhausted keys.

### Other

```
olyqa desktop / gui        Native desktop app
olyqa dashboard            Web admin panel + embedded chat (--stop / --status)
olyqa proxy                OpenAI-compatible local proxy backed by an OAuth provider
olyqa portal               Quick setup / sign in via Nous Portal
olyqa kanban <verb>        Multi-agent work-queue board
olyqa project              Named multi-folder workspaces
olyqa skin list|use|set    Switch/tweak skins (see references/themes.md)
olyqa pets <verb>          Pet mascots (see references/petdex.md)
olyqa memory setup|status|off|reset   Memory provider
olyqa secrets bitwarden|onepassword   External secret stores
olyqa moa                  Mixture-of-Agents slots
olyqa hooks / security / backup / import / checkpoints / console
olyqa logs [-f] [errors]   View agent/error logs
olyqa send                 One-off message through a gateway platform
olyqa pairing / plugins / insights / journey / computer-use
olyqa acp                  ACP server (IDE integration)
olyqa completion bash|zsh|fish
olyqa update / uninstall / claw migrate
```

Plugin- and provider-supplied subcommands (e.g. `hermes photon setup`) only appear once their plugin is installed/active.

### Where to Find Things

| Looking for... | Location |
|---|---|
| Config options | `olyqa config edit` · [Configuration docs](https://github.com/samjuniors/OLYQA/blob/OLYQA/website/docs/user-guide/configuration.md) |
| Tools / toolsets | `olyqa tools list` · [Tools reference](https://github.com/samjuniors/OLYQA/blob/OLYQA/website/docs/reference/tools-reference.md) |
| Skills catalog | `olyqa skills browse` · [Skills catalog](https://github.com/samjuniors/OLYQA/blob/OLYQA/website/docs/reference/skills-catalog.md) |
| Provider setup | `olyqa model` · [Providers guide](https://github.com/samjuniors/OLYQA/blob/OLYQA/website/docs/integrations/providers.md) |
| Env variables | `olyqa config env-path` · [Env vars reference](https://github.com/samjuniors/OLYQA/blob/OLYQA/website/docs/reference/environment-variables.md) |
| Gateway logs | `~/.olyqa/logs/gateway.log` (or `olyqa logs`) |
| Sessions | `olyqa sessions browse` (reads state.db) |
