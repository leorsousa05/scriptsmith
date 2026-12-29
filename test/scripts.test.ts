import { beforeEach, expect, test } from "bun:test";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  activeScripts, checkScript, createScript, deleteScript, findScript, listScripts, promoteScript, setDescription,
} from "../src/scripts";

let cwd: string;
let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
  process.env.HOME = home;
});

const header = (name: string, description = "does a thing") =>
  `#!/usr/bin/env python3\n# ---\n# name: ${name}\n# description: ${description}\n# usage: ${name}.py\n# ---\n`;
const put = (root: string, file: string, text: string) => {
  const dir = join(root, ".claude", "scripts");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), text);
  return join(dir, file);
};

test("create writes a template that passes check", () => {
  for (const lang of ["py", "sh"] as const) {
    const path = createScript(cwd, `demo-${lang}`, lang, "project");
    expect(path).toEndWith(`.claude/scripts/demo-${lang}.${lang}`);
    expect(statSync(path).mode & 0o111).not.toBe(0);
    expect(findScript(cwd, `demo-${lang}`).name).toBe(`demo-${lang}`);
    setDescription(cwd, `demo-${lang}`, "project", "demo");
    appendFileSync(path, "# step[input]: Args\n");
    checkScript(cwd, `demo-${lang}`);
    expect(Bun.spawnSync([path, "--help"]).exitCode).toBe(0);
  }
});

test("create refuses taken and invalid names", () => {
  createScript(cwd, "demo", "py", "project");
  expect(() => createScript(cwd, "demo", "sh", "project")).toThrow("exists");
  expect(() => createScript(cwd, "../x", "py", "project")).toThrow("name");
  expect(() => createScript(cwd, "A b", "py", "project")).toThrow("name");
});

test("check fails on missing description, wrong name and syntax error", () => {
  put(cwd, "a.py", header("a", ""));
  put(cwd, "b.py", header("other"));
  put(cwd, "c.py", header("c") + "def (:\n");
  expect(() => checkScript(cwd, "a")).toThrow("description");
  expect(() => checkScript(cwd, "b")).toThrow("name");
  expect(() => checkScript(cwd, "c")).toThrow("syntax");
});

test("check fails when a script has no step marker", () => {
  put(cwd, "n.py", header("n") + "print(1)\n");
  expect(() => checkScript(cwd, "n")).toThrow("step");
});

test("check does not execute the script", () => {
  const marker = join(cwd, "ran");
  put(cwd, "m.py", header("m") + "# step[process]: Touch\n" + `open(${JSON.stringify(marker)}, "w")\n`);
  checkScript(cwd, "m");
  expect(existsSync(marker)).toBe(false);
});

test("project wins in activeScripts; listScripts has both", () => {
  put(home, "d.py", header("d", "global one"));
  put(cwd, "d.py", header("d", "project one"));
  expect(listScripts(cwd).map((s) => s.scope)).toEqual(["project", "global"]);
  expect(activeScripts(cwd).map((s) => s.description)).toEqual(["project one"]);
});

test("promote moves to global and refuses to overwrite", () => {
  createScript(cwd, "p", "py", "project");
  expect(promoteScript(cwd, "p")).toStartWith(home);
  expect(findScript(cwd, "p").scope).toBe("global");
  createScript(cwd, "p", "py", "project");
  expect(() => promoteScript(cwd, "p")).toThrow("exists");
});

test("symlinks are ignored, both file and folder", () => {
  const secret = join(home, "secret.py");
  writeFileSync(secret, header("leak"));
  mkdirSync(join(cwd, ".claude", "scripts"), { recursive: true });
  symlinkSync(secret, join(cwd, ".claude", "scripts", "leak.py"));
  expect(listScripts(cwd)).toEqual([]);
  expect(() => findScript(cwd, "leak")).toThrow();
  expect(() => deleteScript(cwd, "leak", "project")).toThrow();

  const other = mkdtempSync(join(tmpdir(), "linked-"));
  const outside = mkdtempSync(join(tmpdir(), "outside-"));
  writeFileSync(join(outside, "x.py"), header("x"));
  mkdirSync(join(other, ".claude"));
  symlinkSync(outside, join(other, ".claude", "scripts"));
  expect(listScripts(other)).toEqual([]);
});

test("missing header still lists, long description is cut to one line of 200", () => {
  put(cwd, "bare.sh", "echo hi\n");
  put(cwd, "long.py", header("long", "x".repeat(500)));
  const byName = Object.fromEntries(listScripts(cwd).map((s) => [s.name, s]));
  expect(byName.bare.description).toBe("");
  expect(byName.long.description).toHaveLength(200);
});

test("home as project lists once and promote refuses", () => {
  createScript(home, "h", "py", "project");
  expect(listScripts(home).map((s) => s.scope)).toEqual(["global"]);
  expect(() => promoteScript(home, "h")).toThrow("same");
});

test("setDescription strips newlines and keeps the rest", () => {
  const path = put(cwd, "s.py", header("s") + "print('$& keep')\n");
  setDescription(cwd, "s", "project", "new $& text\nrm -rf /");
  expect(readFileSync(path, "utf8")).toBe(header("s", "new $& text rm -rf /") + "print('$& keep')\n");
});
