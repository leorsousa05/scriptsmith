import { beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sessionContext } from "../src/hooks/session-start";
import { onBash, onBashFailure } from "../src/hooks/post-tool-use";
import { dataDir } from "../src/paths";
import { createScript } from "../src/scripts";
import { usage } from "../src/state";

let cwd: string;
let home: string;
const newProject = () => {
  const dir = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", dir]);
  return dir;
};
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "home-"));
  process.env.HOME = home;
  cwd = newProject();
});

const COMMAND = `curl -s -H "K: SECRET123" https://a.io | jq .x`;

test("third repeat nudges once", () => {
  expect(onBash(COMMAND, cwd)).toBeNull();
  expect(onBash(COMMAND, cwd)).toBeNull();
  expect(onBash(COMMAND, cwd)).toContain("scriptsmith");
  expect(onBash(COMMAND, cwd)).toBeNull();
});

test("an ignored nudge comes back at the tenth repeat", () => {
  const seen = Array.from({ length: 12 }, () => onBash(COMMAND, cwd));
  expect(seen.flatMap((context, i) => (context ? [i + 1] : []))).toEqual([3, 10]);
  expect(seen[9]).toContain("10 times");
});

const ROUTINE = ["bun run lint", "bun run typecheck", "docker compose up"];
const routine = (rounds: number, session?: string) =>
  Array.from({ length: rounds }, () => ROUTINE).flat().map((command) => onBash(command, cwd, session));

test("the same commands in separate calls nudge once as a routine", () => {
  const seen = routine(5, "s1");
  expect(seen.flatMap((context, i) => (context ? [i + 1] : []))).toEqual([9]);
  expect(seen[8]).toContain("3 commands");
});

test("routines need a session and more than one command", () => {
  expect(routine(4).filter(Boolean)).toEqual([]);
  for (let i = 0; i < 12; i++) expect(onBash("bun run lint", cwd, "s2")).toBeNull();
});

test("session context shows usage, flags failures and puts used scripts first", () => {
  createScript(cwd, "aaa", "py", "project");
  const used = createScript(cwd, "zzz", "py", "project");
  onBash("python3 .claude/scripts/zzz.py a", cwd);
  let context = sessionContext(cwd);
  expect(context.indexOf("- zzz")).toBeLessThan(context.indexOf("- aaa"));
  expect(context).toContain("usage: zzz.py [--help]");
  expect(context).not.toContain("last run failed");
  onBashFailure("python3 .claude/scripts/zzz.py a", cwd, "Exit code 1\nKeyError: 'total'\n");
  expect(sessionContext(cwd)).toContain("last run failed");
  expect(usage(used).lastError).toBe("KeyError: 'total'");
  onBash("python3 .claude/scripts/zzz.py a", cwd);
  expect(usage(used).lastError).toBe("");
});

test("an error line that looks like a secret is not stored", () => {
  const path = createScript(cwd, "demo", "py", "project");
  onBashFailure("python3 .claude/scripts/demo.py", cwd, "bad header Bearer abcdefghijklmnopqrstuvwx");
  expect(usage(path).lastError).not.toContain("abcdefgh");
});

test("counts are per project", () => {
  const other = newProject();
  onBash(COMMAND, cwd);
  onBash(COMMAND, cwd);
  expect(onBash(COMMAND, other)).toBeNull();
});

test("running a saved script counts a use, not a repeat", () => {
  const path = createScript(cwd, "demo", "py", "project");
  for (let i = 0; i < 3; i++) expect(onBash(`python3 .claude/scripts/demo.py --x ${i} a b`, cwd)).toBeNull();
  expect(usage(path).count).toBe(3);
  expect(usage(path).lastRun).not.toBeNull();
});

test("home, variable and absolute paths count as use", () => {
  const path = createScript(cwd, "g", "py", "global");
  for (const form of ["~/.claude/scripts/g.py", "$HOME/.claude/scripts/g.py", `"${path}"`]) {
    expect(onBash(`python3 ${form} a b c`, cwd)).toBeNull();
  }
  expect(usage(path).count).toBe(3);
});

test("a path held in a variable counts once, --help does not count", () => {
  const path = createScript(cwd, "demo", "py", "project");
  const command = "S=.claude/scripts/demo.py; scriptsmith check demo && python3 $S --help && python3 ${S} a b";
  for (let i = 0; i < 3; i++) expect(onBash(command, cwd)).toBeNull();
  expect(usage(path).count).toBe(3);
});

test("reading a script or calling scriptsmith is neither use nor repeat", () => {
  const path = createScript(cwd, "demo", "py", "project");
  for (let i = 0; i < 3; i++) {
    expect(onBash("cat .claude/scripts/demo.py", cwd)).toBeNull();
    expect(onBash("scriptsmith new a --sh --global && scriptsmith check a", cwd)).toBeNull();
  }
  expect(usage(path).count).toBe(0);
});

test("no command text on disk", () => {
  for (let i = 0; i < 3; i++) onBash(COMMAND, cwd);
  for (const file of readdirSync(dataDir())) {
    expect(readFileSync(join(dataDir(), file), "utf8")).not.toMatch(/SECRET123|curl/);
  }
});

test("corrupt counts.json restarts", () => {
  mkdirSync(dataDir(), { recursive: true });
  for (const junk of ["{not json", "null"]) {
    writeFileSync(join(dataDir(), "counts.json"), junk);
    expect(onBash(COMMAND, cwd)).toBeNull();
  }
});

test("session context lists scripts and is capped", () => {
  const empty = sessionContext(cwd);
  expect(empty).toContain("likely come back with other values");
  expect(empty).not.toContain("saved scripts");
  const path = createScript(cwd, "demo", "py", "project");
  expect(sessionContext(cwd)).toContain("demo");
  expect(sessionContext(cwd)).toContain("describe what this does");
  expect(sessionContext(cwd)).toContain(path);
  for (let i = 0; i < 200; i++) createScript(cwd, `s${i}`, "sh", "project");
  expect(sessionContext(cwd).length).toBeLessThanOrEqual(8000);
});

const run = (hook: string, stdin: string) =>
  Bun.spawnSync(["bun", join(import.meta.dir, "..", "src", "hooks", hook)], {
    stdin: Buffer.from(stdin),
    env: { ...process.env, HOME: home },
  });

test("hooks stay silent on bad input", () => {
  for (const hook of ["post-tool-use.ts", "session-start.ts"]) {
    const result = run(hook, "garbage");
    expect([result.exitCode, result.stdout.toString()]).toEqual([0, ""]);
  }
});

test("hooks print the context JSON Claude Code expects", () => {
  const input = JSON.stringify({ cwd, hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: COMMAND } });
  run("post-tool-use.ts", input);
  run("post-tool-use.ts", input);
  const out = JSON.parse(run("post-tool-use.ts", input).stdout.toString());
  expect(out.hookSpecificOutput.hookEventName).toBe("PostToolUse");
  expect(out.hookSpecificOutput.additionalContext).toContain("3 times");
});
