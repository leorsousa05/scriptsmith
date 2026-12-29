import { beforeEach, expect, test } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onBash, onBashFailure } from "../src/hooks/post-tool-use";
import { checkScript, createScript, deleteScript, setDescription } from "../src/scripts";
import { findSecrets, outputHasSecret } from "../src/secrets";
import { signature } from "../src/signature";
import { dataDir } from "../src/paths";
import { recordRepeat, recordUse, usage } from "../src/state";

let cwd: string;
beforeEach(() => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "home-"));
  cwd = mkdtempSync(join(tmpdir(), "proj-"));
  Bun.spawnSync(["git", "init", "-q", cwd]);
});

test("a project opened through a symlink still counts runs", () => {
  const path = createScript(cwd, "a", "sh", "project");
  symlinkSync(cwd, `${cwd}-link`);
  for (let i = 0; i < 3; i++) expect(onBash("bash .claude/scripts/a.sh x y z", `${cwd}-link`)).toBeNull();
  expect(usage(path).count).toBe(3);
});

test("a leading cd is followed, before or after the shell moved", () => {
  const path = createScript(cwd, "a", "sh", "project");
  mkdirSync(join(cwd, "src"));
  onBash("cd .. && bash .claude/scripts/a.sh", join(cwd, "src"));
  onBash("cd src && bash ../.claude/scripts/a.sh", cwd);
  onBash("cd src && bash ../.claude/scripts/a.sh", join(cwd, "src"));
  expect(usage(path).count).toBe(3);
});

test("git global options do not hide a trivial subcommand", () => {
  for (const command of ["git -C /x status", "git -C /x add -A", "git --no-pager log --oneline -5 src", "git -c a.b=1 diff x y"]) {
    expect([command, signature(command)]).toEqual([command, null]);
  }
  expect(signature("git -C /x rebase -i main")).toBe(signature("git rebase -i dev"));
});

test("check looks at both scripts of one name", () => {
  createScript(cwd, "dup", "sh", "global");
  appendFileSync(createScript(cwd, "dup", "sh", "project"), "# step[read]: R\n");
  setDescription(cwd, "dup", "project", "ok");
  expect(() => checkScript(cwd, "dup")).toThrow("description");
});

test("check warns about secrets without printing them", () => {
  const path = createScript(cwd, "s", "sh", "project");
  setDescription(cwd, "s", "project", "ok");
  appendFileSync(path, "# step[read]: R\n");
  expect(checkScript(cwd, "s")).toEqual([]);
  appendFileSync(path, 'API_KEY="abcd1234efgh5678"\nTOKEN="$TOKEN"\ncurl -H "Authorization: Bearer $T"\n');
  const warnings = checkScript(cwd, "s");
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).not.toContain("abcd1234");
});

test("a new script does not inherit an old one's counts", () => {
  recordUse(createScript(cwd, "a", "sh", "project"));
  deleteScript(cwd, "a", "project");
  expect(usage(createScript(cwd, "a", "sh", "project")).count).toBe(0);
});

test("a failed run marks the script until it succeeds", () => {
  const path = createScript(cwd, "a", "sh", "project");
  onBashFailure("bash .claude/scripts/a.sh", cwd);
  expect([usage(path).failures, usage(path).broken, usage(path).count]).toEqual([1, true, 0]);
  onBash("bash .claude/scripts/a.sh", cwd);
  expect([usage(path).failures, usage(path).broken, usage(path).count]).toEqual([1, false, 1]);
  onBashFailure("bash .claude/scripts/a.sh --help", cwd);
  expect(usage(path).broken).toBe(false);
});

test("unquoted shell secrets are flagged, references, paths and python code are not", () => {
  const shell = ["export API_TOKEN=abc123def456", "DB_PASSWORD=hunter2hunter2 ./run.sh"];
  for (const line of shell) expect([line, findSecrets(line, true)]).toEqual([line, [1]]);
  for (const line of ["TOKEN=$OTHER_TOKEN", "TOKEN=$(cat t)", "TOKEN_FILE=/etc/app/token", "SECRET=~/.secret-file"]) {
    expect([line, findSecrets(line, true)]).toEqual([line, []]);
  }
  expect(findSecrets("api_key = load_key_from_env()", false)).toEqual([]);
});

test("a stored error line never keeps part of a token or a password", () => {
  const path = createScript(cwd, "a", "sh", "project");
  const errors = [
    `${"x".repeat(180)} ghp_${"A".repeat(36)}`,
    "curl: (22) https://bob:hunter2pass@host/x returned 403",
    "login failed for password=hunter2pass",
  ];
  for (const error of errors) {
    onBashFailure("bash .claude/scripts/a.sh", cwd, error);
    expect([error, usage(path).lastError]).toEqual([error, "(hidden: looks like a secret)"]);
  }
  expect(findSecrets('url = f"https://{user}:{password}@host"', false)).toEqual([]);
  expect(findSecrets('curl "https://$USER:$PASS@host"', true)).toEqual([]);
});

test("a very long word in inline code does not stall the hook", () => {
  const started = performance.now();
  signature(`python3 - <<'EOF'\nx = ${"a".repeat(80_000)}\nEOF`);
  expect(performance.now() - started).toBeLessThan(500);
});

test("old counters are dropped, recently used ones are kept", () => {
  mkdirSync(dataDir(), { recursive: true });
  const old = Object.fromEntries(Array.from({ length: 6000 }, (_, i) => [`k${i}`, 1]));
  writeFileSync(join(dataDir(), "counts.json"), JSON.stringify(old));
  recordRepeat(cwd, "kept");
  recordRepeat(cwd, "kept");
  const counts = JSON.parse(readFileSync(join(dataDir(), "counts.json"), "utf8"));
  expect(Object.keys(counts)).toHaveLength(5000);
  expect(counts.k0).toBeUndefined();
  expect(recordRepeat(cwd, "kept")).toBe(3);
});

test("space-separated secrets and long URL passwords are hidden, plain messages are not", () => {
  for (const line of ["--password supersecret123 rejected", "token abcdef123456 expired", `https://bob:${"a".repeat(140)}@host`]) {
    expect([line, outputHasSecret(line)]).toEqual([line, true]);
  }
  for (const line of ["password authentication failed for user bob", "token has expired, run login again"]) {
    expect([line, outputHasSecret(line)]).toEqual([line, false]);
  }
});

test("rtk bypass is a wrapper, not the program", () => {
  expect(signature("rtk bypass git status")).toBeNull();
  expect(signature("rtk bypass bun test a b c")).toBe(signature("bun test a b c"));
  const path = createScript(cwd, "a", "sh", "project");
  onBash("rtk bypass bash .claude/scripts/a.sh", cwd);
  expect(usage(path).count).toBe(1);
});
