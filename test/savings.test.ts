import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onBash, onBashFailure } from "../src/hooks/post-tool-use";
import { dataDir, projectRoot } from "../src/paths";
import { createScript, promoteScript } from "../src/scripts";
import { startUi } from "../src/server";
import { recordUse, setMuted, usage } from "../src/state";
import { codeTokens } from "../src/steps";
import { savings } from "../web/src/lib/savings";

let cwd: string;
let home: string;
const TZ = process.env.TZ;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "home-"));
  process.env.HOME = home;
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});
afterEach(() => {
  setSystemTime();
  if (TZ === undefined) delete process.env.TZ;
  else process.env.TZ = TZ;
});

const fail = (name: string) => onBashFailure(`python3 .claude/scripts/${name}.py`, cwd, "boom");

test("a failing saved script asks for a repair once per breakage", () => {
  const path = createScript(cwd, "a", "py", "project");
  expect(fail("a")).toContain(path);
  expect(fail("a")).toBeNull();
  onBash("python3 .claude/scripts/a.py", cwd);
  expect(fail("a")).toContain("scriptsmith");
});

test("a muted project gets no repair message but keeps the failure mark", () => {
  const path = createScript(cwd, "a", "py", "project");
  setMuted(projectRoot(cwd), true);
  expect(fail("a")).toBeNull();
  expect(usage(path).broken).toBe(true);
});

test("--help and unsaved commands give no repair message", () => {
  createScript(cwd, "a", "py", "project");
  expect(onBashFailure("python3 .claude/scripts/a.py --help", cwd)).toBeNull();
  expect(onBashFailure("curl -s https://a.io", cwd)).toBeNull();
});

test("one failed command names each newly broken script once", () => {
  const a = createScript(cwd, "a", "py", "project");
  const b = createScript(cwd, "b", "py", "project");
  const message = onBashFailure(
    "python3 .claude/scripts/a.py && python3 .claude/scripts/b.py && python3 .claude/scripts/a.py",
    cwd,
  )!;
  expect([message.split(a).length, message.split(b).length]).toEqual([2, 2]);
});

test("the failure hook prints the JSON Claude Code expects", () => {
  const path = createScript(cwd, "a", "py", "project");
  const run = (extra: object) =>
    Bun.spawnSync(["bun", join(import.meta.dir, "../src/hooks/post-tool-use.ts")], {
      stdin: Buffer.from(JSON.stringify({
        cwd, tool_name: "Bash", hook_event_name: "PostToolUseFailure", error: "boom",
        tool_input: { command: "python3 .claude/scripts/a.py" }, ...extra,
      })),
      env: { ...process.env, HOME: home },
    }).stdout.toString();
  expect(run({ is_interrupt: true })).toBe("");
  expect(usage(path).broken).toBe(false);
  const { hookSpecificOutput } = JSON.parse(run({}));
  expect(hookSpecificOutput.hookEventName).toBe("PostToolUseFailure");
  expect(hookSpecificOutput.additionalContext).not.toContain("boom");
});

test("the first run is not a reuse; later runs count on their local day", () => {
  process.env.TZ = "America/Sao_Paulo";
  setSystemTime(new Date("2026-12-30T02:30:00Z"));
  const path = createScript(cwd, "a", "py", "project");
  recordUse(path);
  expect(usage(path).days).toEqual({});
  recordUse(path);
  recordUse(path);
  expect(usage(path).days).toEqual({ "2026-12-29": 2 });
});

test("only the newest 90 days are kept", () => {
  const path = createScript(cwd, "a", "py", "project");
  recordUse(path);
  for (let i = 0; i < 100; i++) {
    setSystemTime(new Date(2026, 0, 1 + i, 12));
    recordUse(path);
  }
  const days = Object.keys(usage(path).days);
  expect([days.length, days.at(0), days.at(-1)]).toEqual([90, "2026-01-11", "2026-04-10"]);
});

test("an entry from before daily counts still works", () => {
  setSystemTime(new Date(2026, 5, 1, 12));
  const path = createScript(cwd, "a", "py", "project");
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(join(dataDir(), "usage.json"), JSON.stringify({ [path]: { count: 5 } }));
  expect(usage(path).days).toEqual({});
  recordUse(path);
  expect([usage(path).count, usage(path).days]).toEqual([6, { "2026-06-01": 1 }]);
});

test("promote keeps the daily counts", () => {
  const path = createScript(cwd, "a", "py", "project");
  recordUse(path);
  recordUse(path);
  const moved = promoteScript(cwd, "a");
  expect(Object.values(usage(moved).days)).toEqual([1]);
  expect(usage(path).days).toEqual({});
});

test("tokens leave out blank lines and comments", () => {
  const code = "a".repeat(20) + "\n" + "b".repeat(20);
  expect(codeTokens("#!/usr/bin/env python3\n# ---\n# name: a\n# ---\n")).toBe(0);
  expect(codeTokens(`# c\n\n   # indented\n${code}\n`)).toBe(10);
  expect(codeTokens(code.replace("\n", "\r\n") + "\r\n")).toBe(10);
  expect(codeTokens("x = 1 # why")).toBe(3);
});

test("the list carries tokens and daily reuses", async () => {
  const path = createScript(cwd, "a", "py", "project");
  recordUse(path);
  recordUse(path);
  const ui = startUi(cwd);
  const url = new URL(ui.url);
  const [script] = await (await fetch(`${url.origin}/api/scripts`, { headers: { "X-Token": url.searchParams.get("token")! } })).json();
  ui.stop();
  expect(script.tokens).toBe(codeTokens(readFileSync(path, "utf8")));
  expect(Object.values(script.days)).toEqual([1]);
});

const item = (name: string, count: number, tokens = 10, days: Record<string, number> = {}) =>
  ({ name, count, tokens, days, scope: "project" }) as unknown as Parameters<typeof savings>[0][number];

test("savings count runs after the first", () => {
  const result = savings([item("never", 0), item("once", 1), item("twice", 2), item("often", 5)]);
  expect([result.reuses, result.tokens]).toEqual([5, 50]);
  expect(result.rows.map((row) => row.script.name)).toEqual(["often", "twice"]);
});

test("the trend covers 30 local days and adds scripts together", () => {
  process.env.TZ = "America/New_York"; // clocks moved on 2026-03-08
  const { trend } = savings(
    [item("a", 3, 10, { "2026-03-20": 2, "2026-02-18": 9 }), item("b", 2, 10, { "2026-03-20": 1 })],
    new Date(2026, 2, 20, 0, 30),
  );
  expect(trend).toHaveLength(30);
  expect(new Set(trend.map((t) => t.day)).size).toBe(30);
  expect(trend.at(-1)).toEqual({ day: "2026-03-20", count: 3 });
  expect(trend.reduce((sum, t) => sum + t.count, 0)).toBe(3);
});

test("no scripts gives zeros", () => {
  const { tokens, reuses, rows } = savings([]);
  expect([tokens, reuses, rows]).toEqual([0, 0, []]);
});

test("damaged daily counts are ignored and runs still count", () => {
  setSystemTime(new Date(2026, 5, 1, 12));
  const path = createScript(cwd, "a", "py", "project");
  mkdirSync(dataDir(), { recursive: true });
  const write = (days: unknown) => writeFileSync(join(dataDir(), "usage.json"), JSON.stringify({ [path]: { count: 5, days } }));
  for (const days of [null, "x", [1]]) {
    write(days);
    expect(usage(path).days).toEqual({});
  }
  write({ "2026-06-01": "x", "2026-05-31": 2 });
  recordUse(path);
  expect([usage(path).count, usage(path).days]).toEqual([6, { "2026-05-31": 2, "2026-06-01": 1 }]);
});
