# Scriptsmith: design

A Claude Code plugin that makes Claude turn repeated work into saved scripts and reuse them. "Scriptsmith" is a working name.

## Intent

Claude often redoes a task it has just done. That costs time and tokens and can give a different result each time. The plugin makes Claude notice the repeat, write a script once, and run it from then on. The user can browse and clean up the scripts in a web page.

## Goals

- Detect repeated shell work and tell Claude to script it, without asking the user.
- One script format for every script.
- Make Claude aware of existing scripts, so it runs them instead of rewriting them.
- Project scripts and global scripts.
- Web page to read and manage scripts.

## Non-goals

- Running scripts from the web page.
- An MCP server.
- A workflow engine. A workflow is a script that chains steps.
- Detecting repeated file edits, reads or searches.

## Anti-goals

- A pile of junk scripts for trivial commands.
- Secrets or tenant data saved in scripts or logs.
- Weaker permission prompts than Claude Code has without the plugin.

## Approaches

| Approach | Trade-off |
|---|---|
| 1. Skill only | Smallest. Claude can ignore it, the format is not enforced, use counts are unreliable. |
| **2. Hooks, skill and small CLI (chosen)** | Detection does not depend on Claude remembering. More code than 1. |
| 3. Hooks and MCP server | Easier for Claude to discover. More moving parts, and allowing one "run" tool could allow every script. |

The user chose 2.

## Parts

```
.claude-plugin/plugin.json
hooks/hooks.json        SessionStart, PostToolUse (matcher: Bash)
skills/scriptsmith/SKILL.md
bin/scriptsmith         CLI; bin/ is on Claude's Bash PATH
src/                    Bun + TypeScript
web/                    plain HTML, CSS, JS
```

Requires `bun` and `python3`. No npm dependencies.

### Script format

```python
#!/usr/bin/env python3
# ---
# name: sum-log-errors
# description: Count errors per service in a log folder
# usage: sum-log-errors.py <dir> [--since DATE]
# ---
```

- One file per script. Python by default, bash allowed.
- Must answer `--help`. Takes arguments, no hardcoded one-off values.
- Secrets come from environment variables.
- Project scripts: `<project>/.claude/scripts/`. Global: `~/.claude/scripts/`. A project script wins over a global one with the same name.
- Project root: git top level, else the current directory.

### CLI

| Command | Does |
|---|---|
| `new <name> [--sh] [--global]` | Creates the file from the template. Refuses an existing name. |
| `check <name>` | Validates the header and syntax without running the script. Claude then runs `--help` by path. |
| `list` | Both scopes, with path and description. |
| `promote <name>` | Moves project to global. Refuses to overwrite. |
| `ui` | Starts the web page. |

There is no `run` command. Claude runs a script by its path (`python3 .claude/scripts/x.py`), so the permission prompt shows the real script.

### Detection (PostToolUse)

- Only successful Bash calls.
- Signature: split the command on `&&`, `;` and `|`; keep program names, subcommands and flag names; replace quoted text, numbers, paths, inline code and variable values with placeholders.
- Candidate only if it has two or more non-trivial steps, or one step with inline code or several arguments. `ls`, `cd`, `cat`, `git status` and the like are trivial.
- At the third match in the same project, counted across sessions, the hook adds context: script this now if it really is the same task, otherwise ignore. Once per signature.
- Stored: a hash of the signature, a count and a flag. No command text.
- A command that runs a saved script counts as a use (count and last run), not as a repeat.
- A failing hook stays silent and never blocks work.

Matching is loose on purpose; Claude makes the final call. Repeated sequences spread over separate Bash calls are not detected by the hook. The skill asks Claude to watch for those itself.

### Session start

The hook adds the list of scripts (name, description, path), capped at about 8,000 characters, plus one line: use these before doing the work by hand. It also always adds a standing instruction: script a task that will likely come back with other values (added 2026-12-22, because shape matching alone misses tasks Claude writes differently each time).

### Skill

Check existing scripts first. Then `new`, edit, `check`, run. Say one line about what was saved. Save to the project only; promote when the user asks. Do not script destructive or one-off work.

### Web page

- `Bun.serve` on 127.0.0.1, random port, random token in the URL, Host header checked.
- Shows the current project's scripts and the global ones: search, code view, description, use count, last run.
- Actions: edit description, delete (with confirm), promote.
- Script text is escaped. File operations accept only a script name and a scope, never a path.

Usage data and counters live in `~/.claude/scriptsmith/`, outside git.

## Risks

- Checked 2026-12-22: Claude Code blocks writes under `.claude/` in accept-edits mode ("sensitive file") and allows them in auto mode. The user chose to keep `.claude/scripts/`, so outside auto mode, saving a script asks for permission first.
- Claude may save a wrong script and reuse it. The web page is the cleanup.
- Project scripts go into git; review them like other code.

## Checks

`bun test` for the signature function, header parsing, name and path validation and the promote rules. Manual run with `claude --plugin-dir .`: repeat a command three times, then confirm a script appears, is listed next session and shows in the web page.

## Left to the builder

The exact trivial-command list, page styling, and whether to add `marketplace.json` for installing.
