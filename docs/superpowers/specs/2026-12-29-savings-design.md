# Scriptsmith savings: design

## Intent

The user opens the web page daily, and wants strangers from GitHub to see the point of the plugin. Both are answered by showing what saved scripts spared Claude from writing again.

## Goals

- Overview leads with an estimate of tokens not rewritten, the number of reuses and a 30-day trend.
- A list of scripts with reuses and estimate for each.
- The formula is visible on the page. The number is always labelled as an estimate.

## Non-goals

- Hours or money saved.
- Reading Claude Code transcripts.
- The all-projects view and the public demo. Each gets its own design.

## Anti-goals

- A number that looks measured, or that counts comments as saved work.
- Anything loaded from the internet, or packages a plugin user has to install.

## Approaches

| Approach | Trade-off |
|---|---|
| Today's data only | Old runs count, but no trend. |
| **Today's data plus daily counts (chosen)** | Trend and a reason to return. The chart starts empty. |
| Real token use from transcripts | Richer, but depends on a log format and reads private chats. |

## Design

- **Reuses** of a script: runs minus one, never below zero. The first run belongs to writing it.
- **Tokens of a script:** characters of its lines that are neither blank nor comments, divided by 4. Its current size is used, also for past runs.
- **Total:** the sum of reuses times tokens over the listed scripts (this project and global). A global script's runs come from every project, and the page says so.
- **Trend:** `recordUse` also adds one to `days["YYYY-MM-DD"]` (local date) in the script's entry in `usage.json`. 90 days are kept. A run counts in the trend when it is a reuse, not the first run.
- Deleting a script removes its savings and history. Moving it to global keeps them.
- **Page:** a panel at the top of Overview with the total, reuses, a bar per day for 30 days (inline SVG or CSS, no chart library) with text for screen readers, the formula, and the list by script. It replaces the "Runs per script" panel.
- **Empty state:** says that savings appear from a script's second run. The trend says it starts from the day of the update.
- Old `usage.json` entries without `days` still work.

## Fix on fail

When a saved script fails (not an interrupt), the `PostToolUseFailure` hook tells Claude which script failed and to repair it with the scriptsmith skill, if the script and not its input was at fault. It says so once per breakage: again only after a successful run. Muted projects get no message. `--help` runs do not count.

## Roadmap

Each gets its own design: project scout, learning from struggle, adopting existing scripts and example tests, the library review, playbooks, all projects in one view, public demo.

## Checks

`bun test`: fix-on-fail message once per breakage and none when muted; reuses at 0, 1 and 2 runs; comment and blank lines not counted; days added, trimmed to 90, moved on promote. In a browser: both themes, 390px width, no scripts at all.
