import { resolve } from "node:path";
import { home, projectRoot } from "../paths";
import { listScripts } from "../scripts";
import { commandWords, signature } from "../signature";
import { recordRepeat, recordUse } from "../state";

const NUDGE =
  "Scriptsmith: a command of this shape has now run 3 times in this project. If it is the same task, save it as a script now with the scriptsmith skill, without asking the user. If the runs were unrelated, ignore this.";

const INTERPRETER = /(^|\/)(python3?|bash|sh)$/;

/** Saved scripts the command executes, and whether each was only asked for --help. */
function scriptsRun(command: string, cwd: string): { path: string; help: boolean }[] {
  const variables = Object.fromEntries(
    [...command.matchAll(/(?:^|[;&\n])\s*(\w+)=["']?([^\s;&|"']+)/g)].map((m) => [m[1], m[2]]),
  );
  const expand = (word: string) =>
    word
      .replace(/^\$\{?(\w+)\}?$/, (all, name) => variables[name] ?? all)
      .replace(/^(~|\$HOME|\$\{HOME\})(?=\/)/, home());
  const known = new Set(listScripts(cwd).map((script) => script.path));
  return commandWords(command).flatMap(([program, ...rest]) => {
    if (INTERPRETER.test(program ?? "") && rest.includes("-n")) return []; // syntax check only
    const target = INTERPRETER.test(program ?? "") ? rest.find((word) => !word.startsWith("-")) : program;
    const path = target && resolve(cwd, expand(target));
    return path && known.has(path) ? [{ path, help: rest.includes("--help") }] : [];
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

if (import.meta.main) {
  try {
    const { cwd, tool_name, tool_input } = await Bun.stdin.json();
    const context = tool_name === "Bash" ? onBash(tool_input.command, cwd) : null;
    if (context) {
      console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: context } }));
    }
  } catch {
    // A broken hook must never get in the way of the user's work.
  }
}
