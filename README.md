<div align="center">

# Scriptsmith

**Claude does it once by hand, then keeps a script.**

[![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-5b5bd6?style=flat-square)](https://code.claude.com/docs/en/plugins-reference)
[![Bun](https://img.shields.io/badge/Bun-TypeScript-000?style=flat-square&logo=bun)](https://bun.sh)
[![Python](https://img.shields.io/badge/Python-3-3776ab?style=flat-square&logo=python&logoColor=white)](https://www.python.org)

[Getting started](#getting-started) · [How it works](#how-it-works) · [Web page](#web-page) · [Commands](#commands) · [Limits](#limits)

</div>

Scriptsmith is a [Claude Code](https://code.claude.com) plugin that turns repeated work into saved scripts. When a task is likely to come back, Claude writes a small Python or shell script for it, and runs that script the next time instead of working it out again. You browse and clean up the scripts in a local web page.

```text
> What is the total amount per status in orders/north.csv?
  Claude saves .claude/scripts/total-by-status.py and runs it

> Now south.
  python3 .claude/scripts/total-by-status.py orders/south.csv
```

## Getting started

You need [Claude Code](https://code.claude.com), plus `bun`, `python3` and `git` on your `PATH`. There are no npm packages to install.

```bash
git clone https://github.com/leorsousa05/scriptsmith
claude --plugin-dir ./scriptsmith
```

`--plugin-dir` loads the plugin for that session only. Then work as usual.

> [!TIP]
> Saving a script is fully automatic in auto mode. Claude Code protects the `.claude/` folder, so other permission modes ask you before the file is written.

## How it works

- **At session start**, Claude is asked to script any task likely to come back with other values, and gets the list of scripts already saved.
- **After each shell command**, a hook counts its shape, ignoring the values. When the same shape succeeds 3 times in a project, Claude is told to save it as a script.
- **A skill** tells Claude how to write it: one file, a short header, arguments instead of fixed values, and `--help`.

```python
#!/usr/bin/env python3
# ---
# name: total-by-status
# description: Total amount and row count per status in an orders CSV
# usage: total-by-status.py <csv> [<csv> ...]
# ---
```

| What | Where |
| --- | --- |
| Project scripts, committed with your code | `<project>/.claude/scripts/` |
| Global scripts, available everywhere | `~/.claude/scripts/` |
| Counters: hashes and counts, no command text | `~/.claude/scriptsmith/` |

Claude runs scripts by their path, so permission prompts always show the real script.

## Web page

Ask Claude to open the scripts page, or start it yourself from inside your project:

```bash
/path/to/scriptsmith/bin/scriptsmith ui
```

Open the printed link to search scripts, read their code, see how often each one ran, edit descriptions, delete them, or move a project script to global. The page cannot run scripts. It listens on `127.0.0.1` only, and the link carries a random token.

## Commands

Claude has `scriptsmith` on its `PATH` while the plugin is loaded. In your own terminal, use the full path to `bin/scriptsmith`.

| Command | What it does |
| --- | --- |
| `scriptsmith new <name> [--sh] [--global]` | Create a script from the template |
| `scriptsmith check <name>` | Check the header and syntax without running it |
| `scriptsmith list` | List project and global scripts |
| `scriptsmith promote <name>` | Move a project script to global |
| `scriptsmith ui` | Serve the web page |

## Limits

- Claude decides what is worth saving. It may script something you only needed once, or skip something you wanted. Use the web page to clean up.
- Only successful shell commands are counted. Repeated file edits and reads are not detected.
- Matching looks at the shape of one command, so it can miss a repeat or flag an unrelated one.
- Tested on Linux only.

> [!WARNING]
> Scripts that come with a cloned repository are listed to Claude, including their descriptions. Review them like any other code.

## Development

```bash
bun test
```

The design notes are in [`docs/superpowers/specs`](docs/superpowers/specs).
