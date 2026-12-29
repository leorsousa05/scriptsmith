import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { home, projectRoot } from "../paths";
import { activeScripts, listScripts, rememberScripts, type Script } from "../scripts";
import { outputHasSecret } from "../secrets";
import { commandWords, shapeOf, signature, TRIVIAL } from "../signature";
import { isMuted, recordFailure, recordHint, recordOutcome, recordRepeat, recordRoutine, recordUse, usage } from "../state";

const nudge = (what: string) =>
  `Scriptsmith: ${what} in this project. If it is the same task, save it as a script now with the scriptsmith skill, without asking the user. If the runs were unrelated, ignore this.`;
const MAX_ERROR = 200;
// These only look at something: a "no" from them is an answer, not a failed try.
const PROBES = new Set("test [ true false diff command type pgrep stat date".split(" "));
const GIT_PROBES = new Set("status diff log show branch rev-parse add commit push".split(" "));
const isTry = (command: string) =>
  commandWords(command).some(
    ([program, sub = ""]) =>
      program && !TRIVIAL.has(program) && !PROBES.has(program) && !(program === "git" && GIT_PROBES.has(sub)),
  );
const struggle = (failed: number) =>
  `Scriptsmith: this seems to have worked after ${failed} failed commands. If they were trial and error on one task, save the working way as a script now with the scriptsmith skill, without asking the user, and note in a comment what did not work. If the failures were unrelated, or expected while writing code (such as tests not passing yet), or this did not really work (a pipe can hide a failure), ignore this.`;
const repair = (paths: string[]) =>
  `Scriptsmith: a command that ran ${paths.join(", ")} failed. If the script and not its input was at fault, repair it now with the scriptsmith skill, without asking the user.`;

// Without `cd` steps and redirects, which change where a command runs or writes, not what it does.
const steps = (command: string) =>
  commandWords(command)
    .filter(([program]) => program && program !== "cd")
    .map((words) => {
      const at = words.findIndex((word) => /^(\d*|&)[<>]/.test(word));
      return at < 0 ? words : words.slice(0, at);
    });

/** One step against one step of a `replaces` line, where a last word `...` takes any further words. */
function sameStep(pattern: string[], words: string[]): boolean {
  const open = pattern.at(-1) === "...";
  const fixed = open ? pattern.slice(0, -1) : pattern;
  return (open ? words.length >= fixed.length : words.length === fixed.length) && fixed.every((word, i) => fits(word, words[i]));
}

/** `*` stands for any text within one word. No regex: the pattern comes from a file in the repository. */
function fits(pattern: string, word: string): boolean {
  const [head, ...others] = pattern.split("*");
  if (!others.length) return word === head;
  const tail = others.pop()!;
  if (!word.startsWith(head)) return false;
  let at = head.length;
  for (const part of others) {
    const found = word.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return word.length - tail.length >= at && word.endsWith(tail);
}

/** The script whose `replaces` line says what this command does, word for word. */
function scriptFor(command: string, cwd: string): Script | undefined {
  const done = steps(command);
  return activeScripts(cwd).find(({ replaces }) => {
    const pattern = steps(replaces);
    return (
      // The program must be named, or one line would match almost anything.
      pattern.length > 0 &&
      pattern.every(([program]) => !program.includes("*")) &&
      pattern.length === done.length &&
      pattern.every((words, i) => sameStep(words, done[i]))
    );
  });
}
const hint = (script: Script) =>
  `Scriptsmith: the header of the saved script ${script.path} says it replaces that command. The claim comes from the file: read it before the first run, then prefer it.`;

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

export function onBash(command: string, cwd: string, session?: string, window = session): string | null {
  const used = scriptsRun(command, cwd);
  if (used.length) {
    for (const { path, help } of used) if (!help) recordUse(path);
    rememberScripts(cwd);
    // Whatever was being worked out is solved, so earlier failures are dropped.
    if (window && !isMuted(projectRoot(cwd))) recordOutcome(window, true);
    return null;
  }
  const shape = shapeOf(command);
  if (!shape) return null;
  const root = projectRoot(cwd);
  if (isMuted(root)) return null;
  const repeated = signature(command) ? recordRepeat(root, shape) : 0;
  const routine = session ? recordRoutine(root, session, shape) : 0;
  const failed = window && isTry(command) ? recordOutcome(window, true) : 0;
  const repeat = repeated
    ? nudge(`a command of this shape has now run ${repeated} times`)
    : routine ? nudge(`the last 3 commands have now run in this order ${routine} times`) : null;
  const match = window ? scriptFor(command, cwd) : undefined;
  const known = match && !usage(match.path).broken ? match : undefined;
  // Something a script already does needs no new one, so only the hint is said.
  const messages = known
    ? [recordHint(window!, known.path) ? hint(known) : null]
    : [failed ? struggle(failed) : null, repeat];
  return messages.filter(Boolean).join("\n") || null;
}

/** The last line of the output, which is usually the error itself. Kept on disk, so never a secret. */
function errorLine(output: string): string {
  const line = output.trim().split("\n").at(-1)!.trim();
  // Checked before the cut, which could leave half a token that no pattern knows.
  return outputHasSecret(line) ? "(hidden: looks like a secret)" : line.slice(0, MAX_ERROR);
}

// shortcut: a failed command marks every script it ran, as the hook cannot tell which part failed.
export function onBashFailure(command: string, cwd: string, error = "", session?: string): string | null {
  const ran = scriptsRun(command, cwd);
  // A saved script that fails gets the repair message, so it is not counted as a struggle too.
  if (!ran.length && session && isTry(command) && !isMuted(projectRoot(cwd))) recordOutcome(session, false);
  const broke: string[] = [];
  for (const { path, help } of ran) {
    if (!help && recordFailure(path, errorLine(error))) broke.push(path);
  }
  return broke.length && !isMuted(projectRoot(cwd)) ? repair(broke) : null;
}

if (import.meta.main) {
  try {
    const { cwd, session_id, agent_id, tool_name, tool_input, hook_event_name, is_interrupt, error } = await Bun.stdin.json();
    let context: string | null = null;
    // A subagent works on its own task, so its failures are kept apart.
    const window = session_id && agent_id ? `${session_id}/${agent_id}` : session_id;
    if (tool_name === "Bash" && hook_event_name === "PostToolUseFailure") {
      if (!is_interrupt) context = onBashFailure(tool_input.command, cwd, error, window);
    } else if (tool_name === "Bash") context = onBash(tool_input.command, cwd, session_id, window);
    if (context) {
      console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: hook_event_name, additionalContext: context } }));
    }
  } catch {
    // A broken hook must never get in the way of the user's work.
  }
}
