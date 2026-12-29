# Changelog

## Unreleased

- Removed the static demo of the web page (`docs/demo`).

## 0.8.0

- A static demo of the web page, with made-up data, is built into `docs/demo`.
- The web page lists the scripts of other projects. For this, the folder paths of projects with scripts are now saved in `~/.claude/scriptsmith/`.
- `/scriptsmith:playbook <job>` turns a routine into a project skill that mixes scripts, judgment and stops; the web page shows its steps.
- `/scriptsmith:review` proposes merges, repairs and deletions for the saved scripts, and changes nothing without a yes.
- Scripts can keep examples; `scriptsmith test <name>` prints the commands to run and the output to expect.
- Claude is pointed to a saved script when it does by hand what the script's `# replaces:` line names.
- `scriptsmith adopt <file>` lists a file the project already has as a saved script.

## 0.7.0

- When a command works only after several failures, Claude is asked to save the working way as a script.
- `/scriptsmith:scout` also looks in git history for repeated chores.

## 0.6.0

- `/scriptsmith:scout` reads a project and proposes safe development scripts, then builds the ones you pick.

## 0.5.0

- The web page's Overview shows an estimate of the tokens saved scripts spared Claude from writing again, with a 30-day trend of reuses. It replaces "Runs per script".
- When a saved script fails, Claude is asked to repair it, once per breakage.

## 0.4.0

- `scriptsmith mute` and `unmute` turn save suggestions off and on for a project.
- `scriptsmith rm <name>` deletes a script.
- `scriptsmith list` shows run counts and flags failing scripts.
- A script without a description is listed as such.
- Unknown options are refused instead of ignored.
- Sessions writing at the same time no longer lose counts or failure marks.
- More secret shapes are hidden: API key headers, Basic auth, JWTs, GitHub, GitLab and Stripe tokens, passwords in URLs without a user.
- A script argument `-n`, or an interpreter flag with a value, no longer stops a run from being counted.
- Editing a description can no longer leave half a script behind.
- The license of `react-compiler-runtime` is included.

## 0.3.1

- `rtk bypass <command>` counts as the command itself.

## 0.3.0

- Unrelated inline scripts (`python3 -c`, heredocs) no longer count as the same task.
- A run of three commands repeated across separate calls is detected.
- A repeat is pointed out again at the tenth run.
- At session start the script list shows usage, puts the most used first and flags failing scripts.
- The last error line of a failed script is shown on the web page.
- CI runs on macOS as well as Linux.
- The skill gives Claude the full path to `scriptsmith` when it is not on `PATH`.
- A stored error line no longer keeps part of a cut token, a password in a URL or an unquoted `password=` value.
- A very long word in inline code no longer stalls the hook.
- Only the 5,000 most recently used counters are kept.
- With the home folder as project, its scripts are listed as global, so the page no longer offers a move that always fails.
