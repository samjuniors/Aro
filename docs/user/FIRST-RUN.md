# Your first session

This guide assumes OLYQA is installed. If it isn't, start with [INSTALL.md](../../INSTALL.md).

## 1. Connect a model

- **Terminal:** run `olyqa setup`, choose a provider, and enter your API key.
- **Desktop app:** choose a provider when the app asks on first launch, or later in Settings.

To use a local model such as Ollama, choose a custom endpoint and enter its address, for example `http://localhost:11434/v1`.

Your keys stay on your computer and are sent only to the provider they belong to. On Windows they are encrypted for your Windows account. On macOS and Linux they are stored in `~/.olyqa/.env`.

## 2. Open a project

- **Terminal:** `cd` into your project folder and run `olyqa`, or `olyqa --tui` for the full-screen version.
- **Desktop app:** add a project in the sidebar and choose its folder.

## 3. Give it a first task

Start with something that changes nothing:

```text
Review this repository and explain the main entry points.
```

Then try a small change, such as fixing one bug or adding one test. By default OLYQA asks before it edits a file or runs a risky command, so read each request before you approve it.

## 4. Review the result

Check the changes with `git diff` before you commit them. To plan without changing anything, type `/approvals plan`.

Next: the [README](../../README.md#power-users) covers models, approvals, skills, MCP servers and automation.
