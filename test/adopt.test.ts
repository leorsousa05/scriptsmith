import { beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adoptScript, checkScript, listScripts } from "../src/scripts";

let cwd: string;
beforeEach(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
  mkdirSync(join(cwd, "tools"));
});

const file = (name: string, body = 'echo "got $1"\n') => {
  writeFileSync(join(cwd, name), body);
  return name;
};

test("an adopted file is listed, passes check and runs with its arguments from any folder", () => {
  const path = adoptScript(cwd, file("tools/Seed_DB.sh"));
  expect(listScripts(cwd).map((s) => [s.name, s.description, s.replaces])).toEqual([
    ["seed-db", "Runs tools/Seed_DB.sh", "bash tools/Seed_DB.sh ..."],
  ]);
  expect(checkScript(cwd, "seed-db")).toEqual([]);
  expect(Bun.spawnSync(["bash", path, "two words"], { cwd: tmpdir() }).stdout.toString()).toBe("got two words\n");
  expect(readFileSync(join(cwd, "tools/Seed_DB.sh"), "utf8")).toBe('echo "got $1"\n');
});

test("an executable file is run directly", () => {
  file("tools/run", "#!/bin/sh\necho direct\n");
  chmodSync(join(cwd, "tools/run"), 0o755);
  const path = adoptScript(cwd, "tools/run");
  expect(listScripts(cwd)[0].replaces).toBe("./tools/run ...");
  expect(Bun.spawnSync(["bash", path]).stdout.toString()).toBe("direct\n");
});

test("only plain files inside the project with safe names are adopted", () => {
  const outside = mkdtempSync(join(tmpdir(), "out-"));
  writeFileSync(join(outside, "x.sh"), "echo x\n");
  symlinkSync(join(outside, "x.sh"), join(cwd, "link.sh"));
  expect(() => adoptScript(cwd, join(outside, "x.sh"))).toThrow("inside the project");
  expect(() => adoptScript(cwd, "link.sh")).toThrow("inside the project");
  expect(() => adoptScript(cwd, "tools")).toThrow("not a file");
  expect(() => adoptScript(cwd, file('tools/a"$(id).sh'))).toThrow("unsafe");
  expect(() => adoptScript(cwd, file("tools/notes.txt"))).toThrow("do not know how to run");
  expect(listScripts(cwd)).toEqual([]);
});
