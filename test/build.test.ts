import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

// Skipped without dev packages: only people changing the page need them.
test.skipIf(!existsSync(join(root, "node_modules")))("web/dist is built from the current source", () => {
  const out = mkdtempSync(join(tmpdir(), "dist-"));
  const build = Bun.spawnSync([process.execPath, join(root, "build.ts"), out], { cwd: root, stderr: "pipe" });
  expect(build.stderr.toString()).toBe("");
  for (const file of ["index.html", "app.js", "app.css"]) {
    expect(readFileSync(join(root, "web/dist", file), "utf8") === readFileSync(join(out, file), "utf8")).toBe(true);
  }
  for (const file of ["index.html", "app.js", "app.css", "demo.js"]) {
    expect([file, readFileSync(join(root, "docs/demo", file), "utf8") === readFileSync(join(out, "demo", file), "utf8")]).toEqual([file, true]);
  }
}, 30_000);
