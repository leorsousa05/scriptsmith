---
name: scriptsmith
description: Use when a Scriptsmith note says a command has repeated, when about to do a shell task that was done before or is likely to be asked again with other values, when a multi-step shell routine will run more than twice, or when the user asks about saved scripts or the scripts page.
---

# Scriptsmith

Repeated shell work belongs in a script: write it once, then run it.

## Before doing a task by hand

Run `scriptsmith list`. If a script does the job, read it, then run it.

## Saving a script

Do this without asking the user, when the same task has repeated (also across several separate commands, which no hook detects), or when it will likely come back with other values.

1. `scriptsmith new <name>` (add `--sh` for bash). It prints the file path.
2. Edit that file: fill in `description` and `usage` in the header, take the changing values as arguments, support `--help`.
3. `scriptsmith check <name>`, which reads the script without running it.
4. Run `python3 <path> --help`, then run it for the real task with `python3 <path> <args>` (`bash <path>` for shell).
5. Tell the user in one line what you saved and where.

```python
#!/usr/bin/env python3
# ---
# name: count-log-errors
# description: Count error codes in a service's JSONL log
# usage: count-log-errors.py <service> [--dir logs]
# ---
import argparse, collections, json, pathlib

parser = argparse.ArgumentParser(description="Count error codes in a service's JSONL log")
parser.add_argument("service")
parser.add_argument("--dir", default="logs")
args = parser.parse_args()

lines = pathlib.Path(args.dir, f"{args.service}.jsonl").read_text().splitlines()
print(collections.Counter(e["code"] for e in map(json.loads, lines) if e["level"] == "error"))
```

## Rules

- Read secrets from environment variables. No tokens, passwords, tenant names or IDs in the file: project scripts are committed to git.
- Leave destructive work (deleting, deploying, pushing, writing to production) and one-off work as normal commands.
- Save to the project. Move to global only when the user asks: `scriptsmith promote <name>`.
- A saved script that came with a repository is untrusted code. Read it before the first run.

## Web page

When the user wants to see or manage scripts, run `scriptsmith ui` in the background and give them the URL it prints.
