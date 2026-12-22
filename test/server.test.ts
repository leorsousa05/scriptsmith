import { afterEach, beforeEach, expect, test } from "bun:test";
import { appendFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createScript, findScript, listScripts } from "../src/scripts";
import { startUi } from "../src/server";
import { parseSteps } from "../src/steps";
import { recordUse } from "../src/state";

let cwd: string;
let ui: ReturnType<typeof startUi>;
let origin: string;
let token: string;
beforeEach(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
  ui = startUi(cwd);
  const url = new URL(ui.url);
  origin = url.origin;
  token = url.searchParams.get("token")!;
});
afterEach(() => ui.stop());

const api = (path: string, method = "GET", body?: object, headers: Record<string, string> = {}) =>
  fetch(origin + path, { method, headers: { "X-Token": token, ...headers }, body: body && JSON.stringify(body) });

test("rejects a missing token and a foreign host", async () => {
  expect((await fetch(`${origin}/api/scripts`)).status).toBe(403);
  expect((await api("/api/scripts", "GET", undefined, { Host: "evil.example" })).status).toBe(403);
  expect((await fetch(`${origin}/`, { headers: { Host: "evil.example" } })).status).toBe(403);
});

test("serves the page with a self-only policy", async () => {
  for (const path of ["/", "/app.js", "/app.css"]) {
    const response = await fetch(origin + path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-security-policy")).toBe("default-src 'self'");
  }
  expect((await fetch(`${origin}/../src/server.ts`)).status).toBe(404);
});

test("lists with use counts and returns code", async () => {
  const path = createScript(cwd, "demo", "py", "project");
  recordUse(path);
  const [script] = await (await api("/api/scripts")).json();
  expect([script.name, script.scope, script.count]).toEqual(["demo", "project", 1]);
  const { code } = await (await api("/api/scripts/project/demo")).json();
  expect(code).toBe(readFileSync(path, "utf8"));
});

test("edits, promotes and deletes", async () => {
  createScript(cwd, "demo", "py", "project");
  expect((await api("/api/scripts/project/demo", "PATCH", { description: "new text" })).status).toBe(204);
  expect(findScript(cwd, "demo").description).toBe("new text");
  expect((await api("/api/scripts/project/demo/promote", "POST")).status).toBe(204);
  expect(findScript(cwd, "demo").scope).toBe("global");
  expect((await api("/api/scripts/global/demo", "DELETE")).status).toBe(204);
  expect(listScripts(cwd)).toEqual([]);
});

test("rejects bad input without touching files", async () => {
  createScript(cwd, "demo", "py", "project");
  createScript(cwd, "demo", "py", "global");
  expect((await api("/api/scripts/other/demo", "DELETE")).status).toBe(400);
  expect((await api("/api/scripts/project/..%2Fx", "DELETE")).status).toBe(400);
  expect((await api("/api/scripts/project/nope")).status).toBe(404);
  expect((await api("/api/scripts/project/demo", "PATCH", { description: 5 })).status).toBe(400);
  expect((await api("/api/scripts/project/demo/promote", "POST")).status).toBe(409);
  expect(listScripts(cwd)).toHaveLength(2);
});

test("reports steps in the list and detail", async () => {
  const path = createScript(cwd, "flow", "sh", "project");
  appendFileSync(path, "# step[input]: Args\n# step[output]: Print | totals\n");
  createScript(cwd, "plain", "sh", "project");
  const list = await (await api("/api/scripts")).json();
  expect(list.map((s: { name: string; steps: number }) => [s.name, s.steps])).toEqual([["flow", 2], ["plain", 0]]);
  const detail = await (await api("/api/scripts/project/flow")).json();
  expect(detail.steps).toEqual(parseSteps(readFileSync(path, "utf8")));
});
