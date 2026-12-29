<div align="center">

<img src="assets/banner.png" alt="Scriptsmith: Claude does it once by hand, then keeps a script. A hammer forging lines of code on an anvil." width="100%">

A [Claude Code](https://code.claude.com) plugin that turns repeated shell work into saved scripts, with a local web page to manage them.

[![CI](https://img.shields.io/github/actions/workflow/status/leorsousa05/scriptsmith/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/leorsousa05/scriptsmith/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green?style=flat-square)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-5b5bd6?style=flat-square)](https://code.claude.com/docs/en/plugins-reference)
![Linux and macOS](https://img.shields.io/badge/Linux_%7C_macOS-lightgrey?style=flat-square)

[Getting started](#getting-started) · [How it works](#how-it-works) · [Web page](#web-page) · [Commands](#commands) · [Limits](#limits) · [Development](#development)

<img src="assets/web-page.png" alt="Scriptsmith web page showing a script as four connected steps, with its code and details below" width="820">

</div>

## Why

Ask Claude for the same thing twice and it works it out twice. With Scriptsmith, a task that is likely to come back becomes a small Python or shell script. Next time Claude runs the script.

```text
> What is the total amount per status in orders/north.csv?
  Claude saves .claude/scripts/total-by-status.py and runs it

> Now south.
  python3 .claude/scripts/total-by-status.py orders/south.csv
```

- **Saved without asking** in auto mode, when a task repeats or will likely return with other values.
- **Plain files** in your repository, so you can read, review and commit them.
- **Visible**: every script shows as a workflow, with its runs and its last failure.

## Getting started

You need [Claude Code](https://code.claude.com), plus `bun`, `python3` and `git` on your `PATH`. There is nothing to install with npm: the web page ships built.

```bash
claude plugin marketplace add leorsousa05/scriptsmith
claude plugin install scriptsmith@scriptsmith
```

Or try it for one session only, with `git clone https://github.com/leorsousa05/scriptsmith` and `claude --plugin-dir ./scriptsmith`. Then work as usual.

To start with scripts on day one, run `/scriptsmith:scout` inside a project. Claude reads how the project is worked on, proposes a few safe development scripts and builds the ones you pick.

> [!TIP]
> Saving a script is fully automatic in auto mode. Claude Code protects the `.claude/` folder, so other permission modes ask you before the file is written.

## How it works

- **At session start**, Claude is asked to script any task likely to come back with other values, and gets the list of scripts already saved with their usage, most used first, with failing ones flagged.
- **After each shell command**, a hook counts its shape, ignoring the values. When the same shape succeeds 3 times in a project, Claude is told to save it as a script, and once more at 10. The same goes for a run of three commands in separate calls. Inline code (`python3 -c`, heredocs) is told apart by what it imports and calls.
- **When a command works only after 3 failures** among the last 8, Claude is asked whether it was trial and error, and if so to save the working way, noting what did not work.
- **When a command is run by hand that a script replaces** (its `# replaces:` line), Claude is pointed to the script, once per session.
- **When a saved script fails**, Claude is asked to repair it, once per breakage. It is marked until a run succeeds, and the last line of its error is shown on the web page.
- **A skill** tells Claude how to write it: one file, a short header, arguments instead of fixed values, `--help`, and a comment above each step.

```python
#!/usr/bin/env python3
# ---
# name: total-by-status
# description: Total amount and row count per status in an orders CSV
# usage: total-by-status.py <csv> [<csv> ...]
# ---

# step[read]: Read rows | one file at a time
# stop: a column is missing
...
# step[output]: Print table | total and count per status
```

| What | Where |
| --- | --- |
| Project scripts, committed with your code | `<project>/.claude/scripts/` |
| Global scripts, available everywhere | `~/.claude/scripts/` |
| Counters: hashes and counts, no command text (the 5,000 most recently used). The folder paths of the last 50 projects that have scripts, so the page can list them. For each script, its reuses per day (90 days are kept). For a failed script, the last error line (hidden if it looks like a secret) | `~/.claude/scriptsmith/` |

Claude runs scripts by their path, so permission prompts always show the real script.

## Web page

Run `/scriptsmith:ui`, ask Claude to open the scripts page, or start it yourself from inside your project:

```bash
/path/to/scriptsmith/bin/scriptsmith ui
```

Open the printed link. It is a dashboard with a sidebar, in light and dark:

- **Overview**: totals, an estimate of what saved scripts spared, with a 30-day trend, what ran last, and which scripts failed last time, never ran or have no steps marked.
- **Scripts**: every script in a table you can search, filter by scope and sort.
- **Other projects**: the scripts of every other project Scriptsmith has seen, read-only.
- **Playbooks**: the steps of each playbook, with judgment steps and stops marked.
- **A script**: its workflow as connected steps, built from the `# step[...]` and `# stop:` comments, with the code below. Select a step to see its lines. Here you can edit the description, delete the script, or move a project script to global.

A script without step comments shows as a single block; ask Claude to add them. The page cannot run or edit code. It listens on `127.0.0.1` only, and the link carries a random token.

## Commands

Claude has `scriptsmith` on its `PATH` while the plugin is loaded. In your own terminal, use the full path to `bin/scriptsmith`, or run `bun link` once inside a clone of this repository to put `scriptsmith` on your `PATH`.

| Command | What it does |
| --- | --- |
| `scriptsmith new <name> [--sh] [--global]` | Create a script from the template |
| `scriptsmith adopt <file>` | List a file the project already has as a script. The file is not changed |
| `scriptsmith check <name>` | Check the header, syntax and step comments without running it; warn about likely secrets |
| `scriptsmith test <name>` | Print the commands and expected output from `<name>.examples.json`. It does not run them |
| `scriptsmith list` | List project and global scripts, with run counts and failures |
| `scriptsmith promote <name>` | Move a project script to global |
| `scriptsmith rm <name> [--global]` | Delete a project script, or with `--global` a global one |
| `scriptsmith mute` / `unmute` | Stop or resume save suggestions in this project. Saved scripts stay listed and counted |
| `scriptsmith ui` | Serve the web page |

Inside Claude Code, `/scriptsmith:scout` proposes scripts for the project, `/scriptsmith:review` tidies the saved ones (each change waits for your yes), `/scriptsmith:playbook <job>` turns a routine into a project skill that mixes scripts, judgment and stops for you, and `/scriptsmith:ui` opens the web page.

## Limits

- Claude decides what is worth saving. It may script something you only needed once, or skip something you wanted. Use the web page to clean up.
- Only successful shell commands count towards a repeat. Repeated file edits and reads are not detected.
- Matching looks at the shape of commands, so it can miss a repeat or flag an unrelated one.
- Tests run on Linux and macOS (CI).
- The secret warning knows common token shapes. It is a reminder, not a scanner.
- A failed command marks every saved script it ran.
- The hook only counts failures. Claude judges whether they were one struggle, so some of these messages will be about unrelated failures.
- The savings number is an estimate: reuses × the size of the script. Nobody can know what Claude would have written without it.

> [!WARNING]
> Scripts that come with a cloned repository are listed to Claude, including their descriptions. Review them like any other code.

## Development

The page is React, TypeScript and Tailwind in `web/src`. The same build writes a static demo with made-up data to `docs/demo`. Its build in `web/dist` is committed, so using the plugin needs no packages; changing the page does.

```bash
bun install
bun run dev        # page with sample scripts, rebuilt on change
bun run build      # before committing a change under web/
bun run typecheck
bun test
```

Three eval cases in `evals/` check that Claude tries to save a script, reuses a saved one and scouts a project without proposing a deploy (the eval sandbox cannot write to `.claude/`, so saving itself is not checked). They call the model, so they cost money, and on Linux need `bubblewrap`, `socat` and unrestricted user namespaces (Ubuntu restricts them by default, and then every shell command in the run fails):

```bash
claude plugin eval . --scaffold --ablation none \
  --allow-tools Bash Write Edit "Read(/$PWD/**)" "Read(/$HOME/.bun/**)"
```

The design notes are in [`docs/superpowers/specs`](docs/superpowers/specs).
