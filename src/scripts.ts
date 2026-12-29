import {
  accessSync, chmodSync, constants, copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync,
  statSync, unlinkSync, writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { assertName, isHomeProject, projectRoot, type Scope, scriptsDir } from "./paths";
import { findSecrets } from "./secrets";
import { forgetUsage, moveUsage, rememberProject } from "./state";
import { parseSteps } from "./steps";

export type Script = { name: string; description: string; usage: string; replaces: string; scope: Scope; path: string };

export const NO_DESCRIPTION = "(no description: read it before use)";
const MAX_DESCRIPTION = 200;
const FILE_NAME = /^([a-z0-9][a-z0-9-]{0,63})\.(py|sh)$/;
const HEADER = /^# ---\r?\n([\s\S]*?)^# ---$/m;
const PLACEHOLDER = "describe what this does";

const isSymlink = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

// A cloned repo could point its scripts folder anywhere; the user's own ~/.claude may be a dotfiles link.
function safeDir(scope: Scope, cwd: string): string | null {
  const dir = scriptsDir(scope, cwd);
  if (scope === "project" && !isHomeProject(cwd) && (isSymlink(dir) || isSymlink(dirname(dir)))) return null;
  return dir;
}

function parseHeader(text: string): Record<string, string> {
  const block = HEADER.exec(text)?.[1] ?? "";
  return Object.fromEntries([...block.matchAll(/^# (\w+):[ \t]*(.*)$/gm)].map((m) => [m[1], m[2].trim()]));
}

function readScope(scope: Scope, cwd: string): Script[] {
  const dir = safeDir(scope, cwd);
  if (!dir || !lstatSync(dir, { throwIfNoEntry: false })) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && FILE_NAME.test(entry.name))
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      let header: Record<string, string>;
      try {
        header = parseHeader(readFileSync(path, "utf8"));
      } catch {
        return []; // one unreadable file must not hide the rest
      }
      return {
        name: FILE_NAME.exec(entry.name)![1],
        description: (header.description ?? "").slice(0, MAX_DESCRIPTION),
        usage: (header.usage ?? "").slice(0, MAX_DESCRIPTION),
        replaces: (header.replaces ?? "").slice(0, MAX_DESCRIPTION),
        scope,
        path,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function listScripts(cwd: string): Script[] {
  if (isHomeProject(cwd)) return readScope("global", cwd); // one folder, so it is listed once, as global
  return [...readScope("project", cwd), ...readScope("global", cwd)];
}

/** Notes where project scripts live, for the page's view of all projects. */
export function rememberScripts(cwd: string): void {
  if (!isHomeProject(cwd) && readScope("project", cwd).length) rememberProject(projectRoot(cwd));
}

export function activeScripts(cwd: string): Script[] {
  const all = listScripts(cwd);
  return all.filter((script, i) => all.findIndex((other) => other.name === script.name) === i);
}

export function findScript(cwd: string, name: string, scope?: Scope): Script {
  assertName(name);
  const [found, twin] = listScripts(cwd).filter((s) => s.name === name && (!scope || s.scope === scope));
  if (!found) throw new Error(`no script named "${name}"`);
  if (twin?.scope === found.scope) throw new Error(`two files are named "${name}"; rename one of them`);
  return found;
}

const template = (name: string, lang: "py" | "sh") => {
  const header = `# ---\n# name: ${name}\n# description: ${PLACEHOLDER}\n# usage: ${name}.${lang} [--help]\n# ---\n`;
  return lang === "py"
    ? `#!/usr/bin/env python3\n${header}import argparse\n\nparser = argparse.ArgumentParser(description="describe what this does")\nargs = parser.parse_args()\n`
    : `#!/usr/bin/env bash\n${header}set -euo pipefail\n\nif [[ "\${1:-}" == "--help" ]]; then\n  echo "usage: ${name}.sh"\n  exit 0\nfi\n`;
};

function freeDir(cwd: string, name: string, scope: Scope): string {
  const dir = safeDir(scope, cwd);
  if (!dir) throw new Error("project scripts folder is a symlink");
  for (const ext of ["py", "sh"]) {
    if (lstatSync(join(dir, `${name}.${ext}`), { throwIfNoEntry: false })) throw new Error(`"${name}" already exists`);
  }
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function createScript(cwd: string, name: string, lang: "py" | "sh", scope: Scope): string {
  assertName(name);
  const path = join(freeDir(cwd, name, scope), `${name}.${lang}`);
  writeFileSync(path, template(name, lang), { flag: "wx" });
  forgetUsage(path); // one removed by hand may have left counts behind
  chmodSync(path, 0o755);
  return path;
}

const RUNNERS: Record<string, string> = { ".sh": "bash", ".py": "python3", ".js": "bun", ".ts": "bun" };

const isExecutable = (path: string) => {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
};

/** Writes a small script that runs a file the project already has, so it is listed and counted. */
export function adoptScript(cwd: string, file: string): string {
  const root = realpathSync(projectRoot(cwd));
  const source = realpathSync(resolve(cwd, file));
  const inside = relative(root, source);
  if (inside.startsWith("..") || resolve(inside) === inside) throw new Error("only files inside the project can be adopted");
  if (!statSync(source).isFile()) throw new Error(`${file} is not a file`);
  // The path goes into shell code, so anything the shell could read as more than a path is refused.
  if (!/^[\w./ -]+$/.test(inside)) throw new Error(`unsafe characters in "${inside}"; rename it first`);
  // Run as it is only if the system can tell how; otherwise by its extension.
  const direct = isExecutable(source) && readFileSync(source, "utf8").startsWith("#!");
  const runner = direct ? "" : RUNNERS[extname(source)];
  if (runner === undefined) throw new Error(`do not know how to run ${inside}; make it executable`);
  const name = basename(inside, extname(inside)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  const path = createScript(cwd, name, "sh", "project");
  const target = runner ? inside : `./${inside}`;
  const shown = [runner, target.includes(" ") ? `"${target}"` : target, "..."].filter(Boolean).join(" ");
  writeFileSync(path, [
    "#!/usr/bin/env bash",
    "# ---",
    `# name: ${name}`,
    `# description: Runs ${inside}`,
    `# usage: ${name}.sh [arguments of ${basename(inside)}]`,
    `# replaces: ${shown}`,
    `# adopts: ${inside}`,
    "# ---",
    `# step[process]: Run ${basename(inside)}`,
    // -L takes `..` by name, so a linked .claude folder does not lead elsewhere.
    'root=$(cd -L "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -L)',
    `exec ${runner ? `${runner} ` : ""}"$root/${inside}" "$@"`,
    "",
  ].join("\n"));
  return path;
}

function checkFile(path: string, name: string): string[] {
  const code = readFileSync(path, "utf8");
  const header = parseHeader(code);
  if (header.name !== name) throw new Error(`header name must be "${name}"`);
  if (!header.description || header.description === PLACEHOLDER) throw new Error("header description is missing");
  // Parse only: running it here would bypass the permission prompt for the script itself.
  const parse = path.endsWith(".py")
    ? ["python3", "-I", "-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", path]
    : ["bash", "-n", path];
  const result = Bun.spawnSync(parse, { stderr: "pipe" });
  if (!result.success) throw new Error(`syntax error:\n${result.stderr.toString()}`);
  if (!parseSteps(code).length) throw new Error('no step markers: add "# step[read]: Title" above each block');
  return findSecrets(code, path.endsWith(".sh")).map((line) => `${path}: line ${line} looks like a secret; read it from an environment variable`);
}

/** Checks every script of this name, project and global. Returns warnings. */
export function checkScript(cwd: string, name: string): string[] {
  const scopes = [...new Set(listScripts(cwd).filter((s) => s.name === name).map((s) => s.scope))];
  if (!scopes.length) findScript(cwd, name); // throws the usual message
  return scopes.flatMap((scope) => {
    const { path } = findScript(cwd, name, scope);
    try {
      return checkFile(path, name);
    } catch (error) {
      throw new Error(`${path}: ${(error as Error).message}`);
    }
  });
}

const examplesOf = (path: string) => path.replace(/\.(py|sh)$/, ".examples.json");
// A symlink could point anywhere, so only a plain file counts.
const hasExamples = (path: string) => lstatSync(examplesOf(path), { throwIfNoEntry: false })?.isFile() ?? false;
const quoted = (word: string) => `'${word.replaceAll("'", `'\\''`)}'`;

/**
 * The commands a script's examples stand for. They are only printed: whoever runs them does so by the
 * script's path, so the permission prompt for the script still applies.
 */
export function exampleRuns(cwd: string, name: string): { command: string; expect: string }[] {
  const { path } = findScript(cwd, name);
  if (!hasExamples(path)) throw new Error(`no examples: add ${examplesOf(path)}`);
  let examples: unknown;
  try {
    examples = JSON.parse(readFileSync(examplesOf(path), "utf8"));
  } catch {
    throw new Error(`${examplesOf(path)} is not valid JSON`);
  }
  const valid = (e: { args?: unknown; expect?: unknown }) =>
    Array.isArray(e?.args) && e.args.every((arg) => typeof arg === "string") && typeof e.expect === "string";
  if (!Array.isArray(examples) || !examples.every(valid)) {
    throw new Error('examples must be a list of {"args": ["..."], "expect": "output"}');
  }
  // A line break in an argument would let a repository's file forge lines of the printed list.
  if ((examples as { args: string[] }[]).some(({ args }) => args.some((arg) => /[\x00-\x1f\x7f]/.test(arg)))) {
    throw new Error("example arguments must not contain control characters");
  }
  const runner = path.endsWith(".py") ? "python3" : "bash";
  return (examples as { args: string[]; expect: string }[]).map(({ args, expect }) => ({
    command: [runner, ...[path, ...args].map(quoted)].join(" "),
    expect,
  }));
}

export function promoteScript(cwd: string, name: string): string {
  if (isHomeProject(cwd)) throw new Error("project and global folders are the same");
  const { path } = findScript(cwd, name, "project");
  if (parseHeader(readFileSync(path, "utf8")).adopts) {
    throw new Error("an adopted script runs a file of this project, so it cannot be global");
  }
  const target = join(freeDir(cwd, name, "global"), basename(path));
  // Checked before anything moves.
  if (hasExamples(path) && lstatSync(examplesOf(target), { throwIfNoEntry: false })) {
    throw new Error(`${examplesOf(target)} already exists`);
  }
  copyFileSync(path, target, constants.COPYFILE_EXCL);
  unlinkSync(path);
  if (hasExamples(path)) {
    copyFileSync(examplesOf(path), examplesOf(target), constants.COPYFILE_EXCL);
    unlinkSync(examplesOf(path));
  }
  moveUsage(path, target);
  return target;
}

export function deleteScript(cwd: string, name: string, scope: Scope): void {
  const { path } = findScript(cwd, name, scope);
  unlinkSync(path);
  if (hasExamples(path)) unlinkSync(examplesOf(path));
  forgetUsage(path);
}

export function setDescription(cwd: string, name: string, scope: Scope, text: string): void {
  const { path } = findScript(cwd, name, scope);
  const line = `# description: ${text.replace(/\s+/g, " ").trim().slice(0, MAX_DESCRIPTION)}`;
  let changed = false;
  const bytes = readFileSync(path);
  const source = bytes.toString("utf8");
  if (!Buffer.from(source).equals(bytes)) throw new Error("script is not UTF-8; edit it by hand");
  const next = source.replace(HEADER, (block) =>
    block.replace(/^# description:.*$/m, () => ((changed = true), line)),
  );
  if (!changed) throw new Error("script has no description line in its header");
  // Renamed into place, so a crash or a full disk cannot leave half a script.
  // The name is random and must be new: a cloned repo could plant a symlink at a guessable one.
  const temp = `${path}.${crypto.randomUUID()}`;
  writeFileSync(temp, next, { flag: "wx" });
  try {
    chmodSync(temp, statSync(path).mode);
    renameSync(temp, path);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}
