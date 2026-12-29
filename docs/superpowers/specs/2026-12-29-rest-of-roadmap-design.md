# Scriptsmith rest of the roadmap: design

## Intent

Finish the agreed features in one run: less redoing by hand, a library that stays good, whole jobs automated, and something strangers can see.

## Approaches

| Approach | Trade-off |
|---|---|
| One design, one branch, one release | Fewest stops. Nothing gets real use before the next part is built on it. |
| One at a time | Slower, feedback between parts. |

Chosen by the user: all together. Each part is still its own commit, so one can be dropped.

## Constraints

Unchanged: no new packages for users, the page stays offline and cannot run or edit code, no destructive work in scripts, no command text stored in counters.

## Parts, in build order

### 1. Adopt existing scripts
`scriptsmith adopt <file>` writes a small script in `.claude/scripts/` that runs the file, with header and one step. The file itself is not changed. Claude fills in the description. Only files inside the project.

### 2. "You already have a script"
A script header may say `# replaces: <command>`, written by Claude when saving (and by `adopt`). When a command of the same shape succeeds, the hook says which script does it, once per session. No guessing without that line.

### 3. Examples as tests
`<name>.examples.json` beside a script: arguments and expected output. `scriptsmith test <name>` does **not** run the script: it prints the commands and expected output, and Claude runs them by path, so permission prompts still apply. The skill asks for an example when a script is read-only, and to run it after a repair.

### 4. Library review
`/scriptsmith:review`: Claude reads the saved scripts and proposes merges, arguments instead of fixed values, repairs and deletions. Each change is shown and waits for a yes.

### 5. Playbooks
`/scriptsmith:playbook <job>`: Claude turns a routine into a skill in `.claude/skills/<name>/SKILL.md`, mixing saved scripts, judgment steps and stops for the user. Written only when asked. The page lists playbooks and draws their steps, judgment steps marked differently. Destructive steps always stop for the user.

### 6. All projects
The page gets a view of scripts from every project Scriptsmith has seen. This needs the **project folder paths** saved in `~/.claude/scriptsmith/` (today only hashes). Other projects are read-only there.

### 7. Public demo
A static copy of the page with made-up data, built into `docs/demo/`, for GitHub Pages. Turning Pages on is done only after the user says so.

## Checks

`bun test` for parts 1, 2, 3, 6 and the playbook parser; browser check for 5, 6 and 7; audit and security review of the whole branch. Prompt-only commands (4, 5) are not proven by tests.
