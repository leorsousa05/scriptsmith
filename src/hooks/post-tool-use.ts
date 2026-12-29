import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { home, projectRoot } from "../paths";
import { listScripts } from "../scripts";
import { outputHasSecret } from "../secrets";
import { commandWords, shapeOf, signature } from "../signature";
import { isMuted, recordFailure, recordRepeat, recordRoutine, recordUse } from "../state";

const nudge = (what: string) =>
  `Scriptsmith: ${what} in this project. If it is the same task, save it as a script now with the scriptsmith skill, without asking the user. If the runs were unrelated, ignore this.`;
const MAX_ERROR = 200;
const repair = (paths: string[]) =>
  `Scriptsmith: a command that ran ${paths.join(", ")} failed. If the script and not its input was at fault, repair it now with the scriptsmith skill, without asking the user.`;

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
    let target = program;
    if (INTERPRETER.test(program ?? "")) {
      // Past a redirect or `-`, a path is written to or is only data.
      const end = rest.findIndex((word) => word === "-" || /^(\d*|&)[<>]/.test(word));
      const args = end < 0 ? rest : rest.slice(0, end);
      // Not the first plain word: a flag such as `-W ignore` takes a value.
      const at = args.findIndex((word) => word.startsWith("$") || /\.(py|sh)$/.test(word));
      // Before the script: -n only checks syntax and -m runs a module.
      const flags = args.slice(0, Math.max(at, 0));
      if (flags.includes("-n") || flags.includes("-m")) return [];
      const inline = args.indexOf("-c");
      target = inline >= 0 && (at < 0 || inline < at) ? args[inline + 1] : args[at];
    }
    if (!target) return [];
    // The hook's cwd may already be the folder a `cd` moved to, so both are tried.
    const path = known.get(real(resolve(dir, expand(target)))) ?? known.get(real(resolve(cwd, expand(target))));
    return path ? [{ path, help: rest.includes("--help") }] : [];
  });
}

export function onBash(command: string, cwd: string, session?: string): string | null {
  const used = scriptsRun(command, cwd);
  if (used.length) {
    for (const { path, help } of used) if (!help) recordUse(path);
    return null;
  }
  const shape = shapeOf(command);
  if (!shape) return null;
  const root = projectRoot(cwd);
  if (isMuted(root)) return null;
  const repeated = signature(command) ? recordRepeat(root, shape) : 0;
  const routine = session ? recordRoutine(root, session, shape) : 0;
  if (repeated) return nudge(`a command of this shape has now run ${repeated} times`);
  return routine ? nudge(`the last 3 commands have now run in this order ${routine} times`) : null;
}

/** The last line of the output, which is usually the error itself. Kept on disk, so never a secret. */
function errorLine(output: string): string {
  const line = output.trim().split("\n").at(-1)!.trim();
  // Checked before the cut, which could leave half a token that no pattern knows.
  return outputHasSecret(line) ? "(hidden: looks like a secret)" : line.slice(0, MAX_ERROR);
}

// shortcut: a failed command marks every script it ran, as the hook cannot tell which part failed.
export function onBashFailure(command: string, cwd: string, error = ""): string | null {
  const broke: string[] = [];
  for (const { path, help } of scriptsRun(command, cwd)) {
    if (!help && recordFailure(path, errorLine(error))) broke.push(path);
  }
  return broke.length && !isMuted(projectRoot(cwd)) ? repair(broke) : null;
}

if (import.meta.main) {
  try {
    const { cwd, session_id, tool_name, tool_input, hook_event_name, is_interrupt, error } = await Bun.stdin.json();
    let context: string | null = null;
    if (tool_name === "Bash" && hook_event_name === "PostToolUseFailure") {
      if (!is_interrupt) context = onBashFailure(tool_input.command, cwd, error);
    } else if (tool_name === "Bash") context = onBash(tool_input.command, cwd, session_id);
    if (context) {
      console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: hook_event_name, additionalContext: context } }));
    }
  } catch {
    // A broken hook must never get in the way of the user's work.
  }
}
