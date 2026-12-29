import { beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createScript, deleteScript, exampleRuns, promoteScript } from "../src/scripts";

let cwd: string;
let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "home-"));
  process.env.HOME = home;
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});

const beside = (path: string) => path.replace(/\.(py|sh)$/, ".examples.json");
const make = (examples: unknown, name = "a") => {
  const path = createScript(cwd, name, "py", "project");
  writeFileSync(beside(path), typeof examples === "string" ? examples : JSON.stringify(examples));
  return path;
};

test("examples become quoted commands, and nothing is run", () => {
  const hostile = `it's $(touch ${cwd}/ran); x`;
  const path = make([{ args: ["plain", hostile], expect: "ok\n2 rows" }]);
  const [run] = exampleRuns(cwd, "a");
  expect(run.command.startsWith(`python3 '${path}' 'plain' `)).toBe(true);
  expect(run.expect).toBe("ok\n2 rows");
  const echoed = Bun.spawnSync(["bash", "-c", `printf '%s\\n' ${run.command.slice("python3 ".length)}`]).stdout.toString();
  expect(echoed).toBe(`${path}\nplain\n${hostile}\n`);
  expect(existsSync(join(cwd, "ran"))).toBe(false);
});

test("missing, broken or wrongly shaped examples are refused", () => {
  createScript(cwd, "none", "py", "project");
  expect(() => exampleRuns(cwd, "none")).toThrow("no examples");
  make("{", "broken");
  expect(() => exampleRuns(cwd, "broken")).toThrow("not valid JSON");
  make([{ args: "x", expect: 1 }], "shape");
  expect(() => exampleRuns(cwd, "shape")).toThrow("args");
  const linked = createScript(cwd, "linked", "py", "project");
  writeFileSync(join(cwd, "elsewhere.json"), "[]");
  symlinkSync(join(cwd, "elsewhere.json"), beside(linked));
  expect(() => exampleRuns(cwd, "linked")).toThrow("no examples");
});

test("examples move and go with their script", () => {
  const path = make([{ args: [], expect: "x" }]);
  const moved = promoteScript(cwd, "a");
  expect([existsSync(beside(path)), existsSync(beside(moved))]).toEqual([false, true]);
  deleteScript(cwd, "a", "global");
  expect(existsSync(beside(moved))).toBe(false);
});
