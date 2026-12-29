# Scriptsmith learn from struggle: design

## Intent

A task that took Claude several failed tries is right on the first try next time, even if it never repeated.

## Goals

- When a non-trivial command succeeds after several failures, ask Claude to judge whether it was trial and error, and if so save the working way as a script with the trap noted in a comment.

## Non-goals

- Writing to `CLAUDE.md` or keeping lessons that are not a command.
- Anything on the web page.

## Anti-goals

- A hook that decides by itself that two commands are the same task.
- Command text or error text kept on disk.

## Approaches

| Approach | Trade-off |
|---|---|
| Same program fails, then passes | Precise, but misses a switch to another tool. |
| **Failure streak, Claude judges (chosen)** | Catches switches. Some false nudges, each short. |
| Review at session end | Catches most, costs tokens in every session. |

## Design

- **Window:** per session (and per subagent, if the hook input names one), the outcomes of the last 8 counted commands, as true or false only. The 20 most recent sessions are kept.
- **Counted:** commands that are not trivial and not only probes (`test`, `diff`, `git show` and the like), and run no saved script (those have their own repair message; a successful one empties the window). Interrupted commands are not counted.
- **Nudge:** on a counted success, when the window holds 3 or more failures. The window is then emptied, so one struggle nudges once.
- **Muted projects:** nothing is recorded or said.
- **Message:** `Scriptsmith: this seems to have worked after <n> failed commands. If they were trial and error on one task, save the working way as a script now with the scriptsmith skill, without asking the user, and note in a comment what did not work. If the failures were unrelated, or expected while writing code (such as tests not passing yet), or this did not really work (a pipe can hide a failure), ignore this.`
- A struggle message and a repeat message for the same command are both said.
- A pipe can report success for a failed command; the message tells Claude to ignore it then.
- **Skill:** its description and "Saving a script" name struggle as a reason to save, and ask for the trap in a comment. The rules against secrets and destructive work stay.
- README "How it works" and Limits, CHANGELOG under Unreleased.

## Checks

`bun test`: three failures then a success nudges once; two do not; failures mixed with other successes inside the window count; old failures fall out after 8; trivial, interrupted, saved-script and muted cases are silent; sessions are separate; no command text in the data folder.
