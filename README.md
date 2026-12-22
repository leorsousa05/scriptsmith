# Scriptsmith

A Claude Code plugin that turns repeated shell work into saved scripts, so Claude runs a script instead of redoing the task. A local web page lets you read and manage them.

## Requirements

`bun`, `python3` and `git` on your PATH. No npm packages.

## Install

```bash
git clone https://github.com/leorsousa05/scriptsmith
claude --plugin-dir ./scriptsmith
```

`--plugin-dir` loads the plugin for that session.

## How it works

- After a shell command of the same shape succeeds 3 times in a project, Claude is told to save it as a script. It does not ask you first.
- At session start Claude is told to script any task likely to come back with other values, and gets the list of saved scripts.
- Project scripts: `<project>/.claude/scripts/`. Global scripts: `~/.claude/scripts/`. Counters: `~/.claude/scriptsmith/` (hashes and counts, no command text).

## Web page

Ask Claude to open it, or run it from your own terminal inside the project (the plugin's `bin/` is only on Claude's PATH):

```bash
/path/to/scriptsmith/bin/scriptsmith ui
```

Search, read, edit descriptions, delete, and move project scripts to global. It does not run scripts. It listens on 127.0.0.1 only, and the link holds a token.

## Commands

`scriptsmith new <name> [--sh] [--global]`, `check <name>`, `list`, `promote <name>`, `ui`.

## Limits

- Claude Code protects `.claude/`. Writing a script is automatic in auto mode; other permission modes ask you first.
- Only successful Bash commands are counted. Repeated file edits or reads are not detected.
- Matching looks at the shape of one command. It can miss a repeat or flag an unrelated one; Claude makes the final call.
- Scripts that come with a cloned repository are listed to Claude. Review them like any other code.

## Test

```bash
bun test
```
