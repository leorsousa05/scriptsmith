// Page development: sample scripts in a throwaway HOME, rebuilt when web/ changes. Reload the browser yourself.
import { mkdtempSync, watch, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createScript } from "./src/scripts";
import { startUi } from "./src/server";
import { recordFailure, recordUse } from "./src/state";

const root = import.meta.dir;
process.env.HOME = mkdtempSync(join(tmpdir(), "scriptsmith-home-"));
const project = mkdtempSync(join(tmpdir(), "scriptsmith-project-"));

const sample = (name: string, scope: "project" | "global", body: string) => {
  const path = createScript(project, name, "sh", scope);
  writeFileSync(path, `#!/usr/bin/env bash\n# ---\n# name: ${name}\n# description: Sample: ${name}\n# usage: ${name}.sh\n# ---\n${body}`);
  return path;
};
const report = sample("daily-report", "project", "# step[input]: Read arguments\n# step[read]: Load rows\n# stop: no file\n# step[output]: Print totals\n");
recordUse(report);
recordUse(report);
recordFailure(sample("sync-assets", "global", "# step[process]: Copy files\n"));
sample("unmarked", "project", "echo hi\n");

let timer: Timer | undefined;
const build = () => Bun.spawn([process.execPath, join(root, "build.ts")], { cwd: root, stdio: ["ignore", "inherit", "inherit"] });
await build().exited;
watch(join(root, "web"), { recursive: true }, (_, file) => {
  if (file?.startsWith("dist")) return;
  clearTimeout(timer);
  timer = setTimeout(build, 150);
});
console.log(startUi(project).url);
