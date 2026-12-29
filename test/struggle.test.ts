import { beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onBash, onBashFailure } from "../src/hooks/post-tool-use";
import { dataDir, projectRoot } from "../src/paths";
import { createScript } from "../src/scripts";
import { setMuted } from "../src/state";

let cwd: string;
let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "home-"));
  process.env.HOME = home;
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});

const fail = (command = "chromium --headless --screenshot=a.png x", session = "s") => onBashFailure(command, cwd, "SECRET-ERR", session);
const pass = (command = "playwright-cli open --browser=firefox x", session = "s") => onBash(command, cwd, session);
const times = (n: number, run: () => unknown) => Array.from({ length: n }, () => run());

test("success after three failures asks once, two failures do not", () => {
  times(2, fail);
  expect(pass()).toBeNull();
  fail();
  expect(pass()).toContain("after 3 failed commands");
  expect(pass()).toBeNull();
});

test("successes in between still count, but old failures fall out", () => {
  fail();
  pass("node build.js one");
  fail();
  pass("node build.js two");
  fail();
  expect(pass("node build.js three")).toContain("after 3");

  times(3, () => fail("node x.js", "old"));
  // Trivial commands must not push the failures out of the window.
  times(20, () => pass("ls -la", "old"));
  expect(pass("node y.js", "old")).toContain("after 3");
  times(2, () => fail("node x.js", "slow"));
  times(7, () => pass("node ok.js", "slow"));
  fail("node x.js", "slow");
  expect(pass("node z.js", "slow")).toBeNull();
});

test("trivial, saved-script and other sessions' failures do not count", () => {
  createScript(cwd, "a", "py", "project");
  times(3, () => fail("grep -r nothing ."));
  times(3, () => fail("python3 .claude/scripts/a.py"));
  times(3, () => fail("node x.js", "other"));
  expect(pass()).toBeNull();
});

test("a muted project records and says nothing", () => {
  setMuted(projectRoot(cwd), true);
  times(3, fail);
  expect(pass()).toBeNull();
  expect(readdirSync(dataDir())).not.toContain("outcomes.json");
});

test("no command or error text is kept, and a damaged file is survived", () => {
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(join(dataDir(), "outcomes.json"), JSON.stringify({ s: "junk" }));
  times(3, fail);
  const stored = readFileSync(join(dataDir(), "outcomes.json"), "utf8");
  expect(stored).not.toMatch(/chromium|SECRET/);
  expect(pass()).toContain("after 3");
});

test("through the hook, a subagent has its own window and an interrupt is not a failure", () => {
  const run = (event: string, extra: object = {}) =>
    Bun.spawnSync(["bun", join(import.meta.dir, "../src/hooks/post-tool-use.ts")], {
      stdin: Buffer.from(JSON.stringify({
        cwd, session_id: "s", tool_name: "Bash", hook_event_name: event, tool_input: { command: "node x.js" }, ...extra,
      })),
      env: { ...process.env, HOME: home },
    }).stdout.toString();
  times(3, () => run("PostToolUseFailure", { agent_id: "a1" }));
  times(3, () => run("PostToolUseFailure", { is_interrupt: true }));
  expect(run("PostToolUse")).not.toContain("failed commands");
  expect(run("PostToolUse", { agent_id: "a1" })).toContain("failed commands");
});

test("probing commands neither fail nor succeed for the count", () => {
  times(3, () => fail("test -f dist/app.js"));
  times(3, () => fail("diff a.txt b.txt"));
  expect(pass()).toBeNull();
  times(3, fail);
  for (const probe of ["date", "git branch", "git show HEAD", "true", "command -v node", "pgrep node"]) {
    expect([probe, pass(probe)]).toEqual([probe, null]);
  }
  expect(pass("cd src && node build.js")).toContain("after 3");
});

test("a repeat that lands on the same command is still said", () => {
  const command = "curl -s https://a.io/x | jq .y";
  pass(command);
  pass(command);
  times(3, fail);
  const message = pass(command)!;
  expect(message).toContain("after 3 failed");
  expect(message).toContain("3 times");
});

test("a saved script that works ends the struggle", () => {
  createScript(cwd, "a", "py", "project");
  times(3, fail);
  onBash("python3 .claude/scripts/a.py", cwd, "s");
  expect(pass()).toBeNull();
});
