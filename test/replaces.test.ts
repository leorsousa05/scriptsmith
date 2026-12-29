import { beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onBash } from "../src/hooks/post-tool-use";
import { projectRoot } from "../src/paths";
import { createScript } from "../src/scripts";
import { setMuted } from "../src/state";

let cwd: string;
beforeEach(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});

const script = (name: string, replaces: string) => {
  const path = createScript(cwd, name, "sh", "project");
  writeFileSync(path, readFileSync(path, "utf8").replace("# ---\nset", `# replaces: ${replaces}\n# ---\nset`));
  return path;
};

test("doing by hand what a script replaces points to it, once per session", () => {
  const path = script("one-test", "pytest -q tests/* | tail -5");
  expect(onBash("cd . && rtk pytest -q tests/a.py | tail -5", cwd, "s")).toContain(path);
  expect(onBash("pytest -q tests/b.py | tail -5", cwd, "s") ?? "").not.toContain(path);
  expect(onBash("pytest -q tests/b.py | tail -5", cwd, "t")).toContain(path);
});

test("only the whole command with the same fixed words matches", () => {
  const path = script("seed", "bash tools/seed.sh *");
  for (const command of ["bash tools/other.sh x", "bash tools/seed.sh", "bash tools/seed.sh x y", "bash tools/seed.sh x && date"]) {
    expect([command, onBash(command, cwd, command)?.includes(path) ?? false]).toEqual([command, false]);
  }
  expect(onBash('bash tools/seed.sh "two words"', cwd, "s")).toContain(path);
});

test("a pattern of only wildcards, a muted project or no session stay silent", () => {
  script("any", "* *");
  expect(onBash("node build.js", cwd, "s") ?? "").not.toContain("any.sh");
  script("b", "node build.js");
  expect(onBash("node build.js", cwd) ?? "").not.toContain("b.sh");
  setMuted(projectRoot(cwd), true);
  expect(onBash("node build.js", cwd, "s")).toBeNull();
});
