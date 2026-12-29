// Builds the web page into web/dist. The output is committed, so installing the plugin needs no packages.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = import.meta.dir;
const out = process.argv[2] ?? join(root, "web/dist");
mkdirSync(out, { recursive: true });

const js = await Bun.build({
  entrypoints: [join(root, "web/src/main.tsx")],
  outdir: out,
  naming: "app.js",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
});
if (!js.success) throw new AggregateError(js.logs, "build failed");

const css = Bun.spawnSync(
  [join(root, "node_modules/.bin/tailwindcss"), "-i", "web/src/styles.css", "-o", join(out, "app.css"), "--minify"],
  { cwd: root, stderr: "pipe" },
);
if (!css.success) throw new Error(css.stderr.toString());
copyFileSync(join(root, "web/index.html"), join(out, "index.html"));
