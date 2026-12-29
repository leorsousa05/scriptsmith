import { beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let cwd: string;
let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});

function cli(...args: string[]) {
  const run = Bun.spawnSync([join(import.meta.dir, "../bin/scriptsmith"), ...args], {
    cwd,
    env: { ...process.env, HOME: home },
  });
  return { code: run.exitCode, out: run.stdout.toString().trim(), err: run.stderr.toString() };
}

test("new, check, list, promote and rm work from the command line", () => {
  const path = cli("new", "a", "--sh").out;
  expect(path).toEndWith(".claude/scripts/a.sh");
  expect(cli("check", "a")).toMatchObject({ code: 1 });
  expect(cli("list").out).toContain("runs: 0");
  const moved = cli("promote", "a").out;
  expect(moved).toStartWith(home);
  expect(cli("rm", "a", "--global").code).toBe(0);
  expect(existsSync(moved)).toBe(false);
  expect(cli("rm", "a", "--global").code).toBe(1);
}, 30_000);

test("rm takes the global script only with --global", () => {
  const global = cli("new", "a", "--global").out;
  const project = cli("new", "a").out;
  cli("rm", "a", "--global");
  expect([existsSync(global), existsSync(project)]).toEqual([false, true]);
});

test("an unknown flag is refused and nothing is created", () => {
  expect(cli("new", "a", "--bash").code).toBe(2);
  expect(cli("list").out).toBe("");
});

test("a script with no description says so", () => {
  const path = cli("new", "a").out;
  writeFileSync(path, readFileSync(path, "utf8").replace(/^# description:.*\n/m, ""));
  expect(cli("list").out).toContain("no description");
});

test("rm never falls back to the global script, and takes one name", () => {
  const global = cli("new", "a", "--global").out;
  expect(cli("rm", "a").code).toBe(1);
  expect(cli("rm", "a", "b", "--global").code).toBe(2);
  expect(existsSync(global)).toBe(true);
});
