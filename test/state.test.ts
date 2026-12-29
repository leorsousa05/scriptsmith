import { beforeEach, expect, test } from "bun:test";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onBash, onBashFailure } from "../src/hooks/post-tool-use";
import { sessionContext } from "../src/hooks/session-start";
import { dataDir, projectRoot } from "../src/paths";
import { createScript, setDescription } from "../src/scripts";
import { outputHasSecret } from "../src/secrets";
import { recordRepeat, setMuted, usage } from "../src/state";

let cwd: string;
beforeEach(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});

test("sessions writing at the same time lose no counts", async () => {
  const code = `import { recordRepeat } from ${JSON.stringify(join(import.meta.dir, "../src/state"))};
    for (let i = 0; i < 25; i++) recordRepeat("root", "shape");`;
  const runs = Array.from({ length: 4 }, () => Bun.spawn(["bun", "-e", code], { env: { ...process.env } }));
  expect(await Promise.all(runs.map((run) => run.exited))).toEqual([0, 0, 0, 0]);
  // The 100 above plus this one; no nudge is due, so the count is read from the file.
  recordRepeat("root", "shape");
  const counts: Record<string, number> = await Bun.file(join(dataDir(), "counts.json")).json();
  expect(Object.values(counts)).toEqual([101]);
}, 20_000);

test("a lock left by a killed process does not stall later writes", () => {
  const lock = join(dataDir(), "lock");
  mkdirSync(lock, { recursive: true });
  utimesSync(lock, new Date(0), new Date(0));
  const start = Date.now();
  recordRepeat("root", "shape");
  expect(Date.now() - start).toBeLessThan(500);
  expect(statSync(lock, { throwIfNoEntry: false })).toBeUndefined();
});

test("common secret shapes are hidden", () => {
  // Built from parts so that secret scanners do not flag this file.
  const long = "a1".repeat(20);
  for (const line of [
    `X-Api-Key: ${long}`,
    `api-key=${long}`,
    `Authorization: Basic ${long}`,
    `bad key ${"sk_" + "live_"}${long}`,
    `bad token ${"gho" + "_"}${long}`,
    `bad token ${"glpat" + "-"}${long}`,
    `got ${"eyJ" + long}.${long}.${long}`,
    `cannot reach redis://:${long}@localhost:6379`,
  ]) expect([line, outputHasSecret(line)]).toEqual([line, true]);
  for (const line of ["Basic configuration loaded", "GET http://localhost:8080/a@b failed"]) {
    expect([line, outputHasSecret(line)]).toEqual([line, false]);
  }
});

test("interpreter flags and script arguments do not hide a run", () => {
  const path = createScript(cwd, "a", "py", "project");
  onBash("python3 .claude/scripts/a.py -n 5", cwd);
  onBash("python3 -W ignore .claude/scripts/a.py", cwd);
  expect(usage(path).count).toBe(2);
  onBash("python3 -m py_compile .claude/scripts/a.py", cwd);
  onBash("bash -n .claude/scripts/a.py", cwd);
  expect(usage(path).count).toBe(2);
  onBashFailure("python3 .claude/scripts/a.py -n 5", cwd, "boom");
  expect(usage(path).broken).toBe(true);
});

test("changing a description keeps the file mode", () => {
  const path = createScript(cwd, "a", "py", "project");
  setDescription(cwd, "a", "project", "new words");
  expect(statSync(path).mode & 0o777).toBe(0o755);
});

test("a muted project gets no nudges or habit note, but keeps its script list", () => {
  createScript(cwd, "a", "py", "project");
  setMuted(projectRoot(cwd), true);
  for (let i = 0; i < 5; i++) expect(onBash("curl -s https://a.io | jq .x", cwd)).toBeNull();
  expect(sessionContext(cwd)).toContain("- a:");
  expect(sessionContext(cwd)).not.toContain("save it as a script");
  setMuted(projectRoot(cwd), false);
  expect(sessionContext(cwd)).toContain("save it as a script");
});

test("changing a description never writes through a planted symlink", () => {
  const path = createScript(cwd, "a", "py", "project");
  const victim = join(cwd, "victim");
  writeFileSync(victim, "untouched");
  symlinkSync(victim, `${path}.${process.pid}`);
  setDescription(cwd, "a", "project", "new words");
  expect(readFileSync(victim, "utf8")).toBe("untouched");
  expect(lstatSync(path).isFile()).toBe(true);
});

test("a lock that cannot be made does not stall the hook", () => {
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(join(dataDir(), "lock"), ""); // a file where the folder should go, and too new to be stale
  const start = Date.now();
  recordRepeat("root", "shape");
  expect(Date.now() - start).toBeLessThan(2500);
});

test("more secret names and prefixes are hidden", () => {
  const long = "a1".repeat(20);
  for (const line of [
    `authorization: bearer ${long}`,
    `bad key ${"sk_" + "test_"}${long}`,
    `bad key ${"AS" + "IA"}${"A1".repeat(8)}`,
    `bad key ${"AI" + "za"}${long}`,
    `bad token ${"npm" + "_"}${long}`,
    `bad token ${"xox" + "s-"}${long}`,
    `bad hook ${"wh" + "sec_"}${long}`,
    `passphrase: ${long}`,
    `access_key=${long}`,
    `DB_PWD=${long}`,
  ]) expect([line, outputHasSecret(line)]).toEqual([line, true]);
});

test("writing a script or feeding stdin is not a run; bash -c is", () => {
  const path = createScript(cwd, "a", "py", "project");
  onBash("python3 <<EOF > .claude/scripts/a.py\nprint(1)\nEOF", cwd);
  onBash("bash -s > .claude/scripts/a.py", cwd);
  onBash("python3 - .claude/scripts/a.py", cwd);
  onBash("bash < .claude/scripts/a.py", cwd);
  expect(usage(path).count).toBe(0);
  onBash("bash -c '.claude/scripts/a.py'", cwd);
  onBash("python3 .claude/scripts/a.py > out.txt", cwd);
  expect(usage(path).count).toBe(2);
  expect(outputHasSecret("Authorization: Basic authentication required")).toBe(false);
});

test("writers that all find a stale lock do not crash or lose counts", async () => {
  const lock = join(dataDir(), "lock");
  mkdirSync(lock, { recursive: true });
  utimesSync(lock, new Date(0), new Date(0));
  const code = `import { recordRepeat } from ${JSON.stringify(join(import.meta.dir, "../src/state"))};
    for (let i = 0; i < 10; i++) recordRepeat("root", "shape");`;
  const runs = Array.from({ length: 6 }, () => Bun.spawn(["bun", "-e", code], { env: { ...process.env } }));
  expect(await Promise.all(runs.map((run) => run.exited))).toEqual([0, 0, 0, 0, 0, 0]);
  const counts: Record<string, number> = await Bun.file(join(dataDir(), "counts.json")).json();
  expect(Object.values(counts)).toEqual([60]);
}, 20_000);
