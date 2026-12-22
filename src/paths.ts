import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Scope = "project" | "global";

export const home = () => process.env.HOME ?? homedir();

export function projectRoot(cwd: string): string {
  const git = Bun.spawnSync(["git", "rev-parse", "--show-toplevel"], { cwd, stderr: "ignore" });
  return git.success ? git.stdout.toString().trim() : cwd;
}

export const scriptsDir = (scope: Scope, cwd: string) =>
  join(scope === "global" ? home() : projectRoot(cwd), ".claude", "scripts");

// git reports real paths, so a symlinked HOME must be resolved before comparing.
export const isHomeProject = (cwd: string) => realpathSync(projectRoot(cwd)) === realpathSync(home());

export const dataDir = () => join(home(), ".claude", "scriptsmith");

export function assertName(name: string): void {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error(`invalid name "${name}": use a-z, 0-9 and -`);
}
