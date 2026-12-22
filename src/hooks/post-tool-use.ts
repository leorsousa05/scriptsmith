import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { home, projectRoot } from "../paths";
import { listScripts } from "../scripts";
import { commandWords, signature } from "../signature";
import { recordFailure, recordRepeat, recordUse } from "../state";

const NUDGE =
  "Scriptsmith: a command of this shape has now run 3 times in this project. If it is the same task, save it as a script now with the scriptsmith skill, without asking the user. If the runs were unrelated, ignore this.";

const INTERPRETER = /(^|\/)(python3?|bash|sh)$/;

// Projects reached through a symlink must match the real paths git reports.
function real(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** Saved scripts the command executes, and whether each was only asked for --help. */
function scriptsRun(command: string, cwd: string): { path: string; help: boolean }[] {
  const variables = Object.fromEntries(
    [...command.matchAll(/(?:^|[;&\n])\s*(\w+)=["']?([^\s;&|"']+)/g)].map((m) => [m[1], m[2]]),
  );
  const expand = (word: string) =>
    word
      .replace(/^\$\{?(\w+)\}?$/, (all, name) => variables[name] ?? all)
      .replace(/^(~|\$HOME|\$\{HOME\})(?=\/)/, home());
  const known = new Map(listScripts(cwd).map((script) => [real(script.path), script.path]));
  // shortcut: follows plain `cd dir` steps only, not subshells or pushd.
  let dir = cwd;
  return commandWords(command).flatMap(([program, ...rest]) => {
    if (program === "cd" && rest[0]) dir = resolve(dir, expand(rest[0]));
    if (INTERPRETER.test(program ?? "") && rest.includes("-n")) return []; // syntax check only
    const target = INTERPRETER.test(program ?? "") ? rest.find((word) => !word.startsWith("-")) : program;
    if (!target) return [];
    // The hook's cwd may already be the folder a `cd` moved to, so both are tried.
    const path = known.get(real(resolve(dir, expand(target)))) ?? known.get(real(resolve(cwd, expand(target))));
    return path ? [{ path, help: rest.includes("--help") }] : [];
  });
}

export function onBash(command: string, cwd: string): string | null {
  const used = scriptsRun(command, cwd);
  if (used.length) {
    for (const { path, help } of used) if (!help) recordUse(path);
    return null;
  }
  const shape = signature(command);
  return shape && recordRepeat(projectRoot(cwd), shape) ? NUDGE : null;
}

// shortcut: a failed command marks every script it ran, as the hook cannot tell which part failed.
export function onBashFailure(command: string, cwd: string): void {
  for (const { path, help } of scriptsRun(command, cwd)) if (!help) recordFailure(path);
}

if (import.meta.main) {
  try {
    const { cwd, tool_name, tool_input, hook_event_name, is_interrupt } = await Bun.stdin.json();
    let context: string | null = null;
    if (tool_name === "Bash" && hook_event_name === "PostToolUseFailure") {
      if (!is_interrupt) onBashFailure(tool_input.command, cwd);
    } else if (tool_name === "Bash") context = onBash(tool_input.command, cwd);
    if (context) {
      console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: context } }));
    }
  } catch {
    // A broken hook must never get in the way of the user's work.
  }
}
