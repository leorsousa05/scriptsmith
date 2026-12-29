import { beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onBash } from "../src/hooks/post-tool-use";
import { sessionContext } from "../src/hooks/session-start";
import { createScript } from "../src/scripts";
import { startUi } from "../src/server";
import { knownProjects } from "../src/state";

const project = () => {
  const dir = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", dir]);
  return Bun.spawnSync(["git", "rev-parse", "--show-toplevel"], { cwd: dir }).stdout.toString().trim();
};
beforeEach(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "home-"));
});

async function others(cwd: string) {
  const ui = startUi(cwd);
  const url = new URL(ui.url);
  const response = await fetch(`${url.origin}/api/projects`, { headers: { "X-Token": url.searchParams.get("token")! } });
  ui.stop();
  return response.json();
}

test("only projects with scripts are remembered", () => {
  const empty = project();
  sessionContext(empty);
  expect(knownProjects()).toEqual([]);
  const used = project();
  createScript(used, "a", "sh", "project");
  sessionContext(used);
  const ran = project();
  createScript(ran, "b", "sh", "project");
  onBash("bash .claude/scripts/b.sh", ran);
  expect(knownProjects().sort()).toEqual([used, ran].sort());
});

test("other projects are listed with their own scripts; this one and vanished ones are not", async () => {
  const [here, there, gone] = [project(), project(), project()];
  createScript(here, "mine", "sh", "project");
  createScript(there, "theirs", "sh", "project");
  createScript(there, "shared", "sh", "global");
  createScript(gone, "lost", "sh", "project");
  for (const dir of [here, there, gone]) sessionContext(dir);
  onBash("bash .claude/scripts/theirs.sh", there);
  rmSync(gone, { recursive: true });
  const listed = await others(here);
  expect(listed.map((p: { root: string }) => p.root)).toEqual([there]);
  expect(listed[0].scripts.map((s: { name: string; count: number }) => [s.name, s.count])).toEqual([["theirs", 1]]);
});
