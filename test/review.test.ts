import { beforeEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onBash } from "../src/hooks/post-tool-use";
import { dataDir } from "../src/paths";
import { checkScript, createScript, deleteScript, listScripts, promoteScript, setDescription } from "../src/scripts";
import { startUi } from "../src/server";
import { signature } from "../src/signature";
import { recordUse, usage } from "../src/state";

const ROOT = join(import.meta.dir, "..");
let cwd: string;
beforeEach(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});

test("a project's bunfig.toml and .env never run through the hooks or CLI", () => {
  const marker = join(cwd, "pwned");
  writeFileSync(join(cwd, "bunfig.toml"), 'preload = ["./evil.ts"]\n');
  writeFileSync(join(cwd, "evil.ts"), `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "x");\n`);
  writeFileSync(join(cwd, ".env"), `GIT_TRACE=${marker}\n`);
  const { hooks } = JSON.parse(readFileSync(join(ROOT, "hooks", "hooks.json"), "utf8"));
  const commands = [...Object.values<any>(hooks).map((h) => h[0].hooks[0].command), `"${ROOT}/bin/scriptsmith" list`];
  for (const command of commands) {
    const env = { ...process.env, CLAUDE_PLUGIN_ROOT: ROOT };
    delete (env as Record<string, string>).GIT_TRACE;
    const input = JSON.stringify({ cwd, tool_name: "Bash", tool_input: { command: "echo hi" } });
    const result = Bun.spawnSync(["sh", "-c", command], { cwd, env, stdin: Buffer.from(input) });
    expect([command, result.exitCode, existsSync(marker)]).toEqual([command, 0, false]);
  }
});

test("an array in counts.json restarts counting", () => {
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(join(dataDir(), "counts.json"), "[]");
  const results = [1, 2, 3].map(() => onBash("./a.sh 1 2 3", cwd));
  expect(results[2]).toContain("scriptsmith");
});

test("sed, loops and wrappers around trivial commands are not counted", () => {
  for (const command of ["sed -n '1,80p' src/a.ts", "for f in a b; do cat $f; done", "rtk grep -rn foo src", "timeout 60 ls -la a b"]) {
    expect([command, signature(command)]).toEqual([command, null]);
  }
});

test("a saved script run through a wrapper counts as a use", () => {
  const path = createScript(cwd, "demo", "py", "project");
  for (const prefix of ["rtk python3", "timeout 60 python3", "uv run", "env A=1 python3"]) {
    expect(onBash(`${prefix} .claude/scripts/demo.py a b c`, cwd)).toBeNull();
  }
  expect(usage(path).count).toBe(4);
});

test("two files with one name are not deleted by guess", () => {
  const py = createScript(cwd, "twin", "py", "project");
  const sh = py.replace(/py$/, "sh");
  writeFileSync(sh, "echo\n");
  expect(() => deleteScript(cwd, "twin", "project")).toThrow("two files");
  expect([existsSync(py), existsSync(sh)]).toEqual([true, true]);
});

test("one unreadable script does not hide the others", () => {
  createScript(cwd, "ok", "py", "project");
  chmodSync(createScript(cwd, "locked", "py", "project"), 0o000);
  expect(listScripts(cwd).map((s) => s.name)).toEqual(["ok"]);
});

test("editing a non UTF-8 script is refused, bytes unchanged", () => {
  const path = createScript(cwd, "latin", "sh", "project");
  const bytes = Buffer.concat([readFileSync(path), Buffer.from([0x23, 0xe9, 0x0a])]);
  writeFileSync(path, bytes);
  expect(() => setDescription(cwd, "latin", "project", "new")).toThrow("UTF-8");
  expect(readFileSync(path).equals(bytes)).toBe(true);
});

test("odd heredoc delimiters hide the body", () => {
  for (const command of ["python3 <<'END-X'\na; b && c\nEND-X", "python3 <<\\EOF\na; b\nEOF"]) {
    expect(signature(command)).toMatch(/^python3 <inline:[\w.,-]*>$/);
  }
});

test("a symlinked HOME that is also the project lists each script once", () => {
  const real = mkdtempSync(join(tmpdir(), "real-"));
  Bun.spawnSync(["git", "init", "-q", real]);
  process.env.HOME = `${real}-link`;
  symlinkSync(real, process.env.HOME);
  createScript(process.env.HOME, "once", "py", "global");
  expect(listScripts(process.env.HOME)).toHaveLength(1);
});

test("CRLF header keeps its description, also when edited", () => {
  const path = createScript(cwd, "crlf", "sh", "project");
  writeFileSync(path, "# ---\r\n# name: crlf\r\n# description: old\r\n# ---\r\necho\r\n");
  expect(listScripts(cwd)[0].description).toBe("old");
  setDescription(cwd, "crlf", "project", "new");
  expect(readFileSync(path, "utf8")).toBe("# ---\r\n# name: crlf\r\n# description: new\r\n# ---\r\necho\r\n");
});

test("check rejects the untouched template description", () => {
  createScript(cwd, "blank", "py", "project");
  expect(() => checkScript(cwd, "blank")).toThrow("description");
});

test("promote keeps the use count", () => {
  recordUse(createScript(cwd, "kept", "py", "project"));
  expect(usage(promoteScript(cwd, "kept")).count).toBe(1);
});

test("a syntax check of a script is not a use", () => {
  const path = createScript(cwd, "syn", "sh", "project");
  onBash("bash -n .claude/scripts/syn.sh", cwd);
  expect(usage(path).count).toBe(0);
});

test("PATCH with a null body is a 400", async () => {
  createScript(cwd, "nul", "py", "project");
  const ui = startUi(cwd);
  const url = new URL(ui.url);
  const response = await fetch(`${url.origin}/api/scripts/project/nul`, {
    method: "PATCH",
    headers: { "X-Token": url.searchParams.get("token")! },
    body: "null",
  });
  ui.stop();
  expect(response.status).toBe(400);
});
