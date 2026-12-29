import { beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listPlaybooks, type Playbook } from "../src/playbooks";
import { startUi } from "../src/server";
import { parseHash } from "../web/src/lib/route";

let cwd: string;
beforeEach(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});

const skill = (name: string, body: string, root = cwd) => {
  mkdirSync(join(root, ".claude/skills", name), { recursive: true });
  writeFileSync(join(root, ".claude/skills", name, "SKILL.md"), body);
};
const BOOK = [
  "---", "name: release", "description: Ship a version", "---", "<!-- scriptsmith: playbook -->",
  "## step[script]: Test | run the tests", "text", "## step[judge]: Changelog", "## step[odd]: Other", "## step[stop]: Ask | before pushing",
].join("\r\n");

test("a playbook becomes its steps; other skills and links are left out", async () => {
  skill("release", BOOK);
  skill("plain", "---\nname: plain\n---\n## step[script]: x");
  const outside = mkdtempSync(join(tmpdir(), "out-"));
  skill("linked", BOOK, outside);
  symlinkSync(join(outside, ".claude/skills/linked"), join(cwd, ".claude/skills/linked"));
  const expected: Playbook[] = [{
    name: "release",
    description: "Ship a version",
    steps: [
      { kind: "script", title: "Test", note: "run the tests" },
      { kind: "judge", title: "Changelog", note: "" },
      { kind: "judge", title: "Other", note: "" },
      { kind: "stop", title: "Ask", note: "before pushing" },
    ],
  }];
  expect(listPlaybooks(cwd)).toEqual(expected);
  const ui = startUi(cwd);
  const url = new URL(ui.url);
  const response = await fetch(`${url.origin}/api/playbooks`, { headers: { "X-Token": url.searchParams.get("token")! } });
  expect(await response.json()).toEqual(expected);
  ui.stop();
});

test("the page knows the playbooks address", () => {
  expect(parseHash("#playbooks")).toEqual({ page: "playbooks" });
  expect(parseHash("#projects")).toEqual({ page: "projects" });
});
