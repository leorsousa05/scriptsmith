// Builds the web page into web/dist. The output is committed, so installing the plugin needs no packages.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { demo } from "./web/demo/data";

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

// The public demo: the same page as static files, with made-up data in place of the server.
const site = process.argv[2] ? join(out, "demo") : join(root, "docs/demo");
mkdirSync(site, { recursive: true });
copyFileSync(join(out, "app.js"), join(site, "app.js"));
copyFileSync(join(out, "app.css"), join(site, "app.css"));
copyFileSync(join(root, "web/dist/LICENSES.txt"), join(site, "LICENSES.txt"));
writeFileSync(join(site, "demo.js"), `const DEMO = ${JSON.stringify(demo)};\n${readFileSync(join(root, "web/demo/shim.js"), "utf8")}`);
// Relative addresses: GitHub Pages serves a project from a folder, not the root.
const page = readFileSync(join(root, "web/index.html"), "utf8")
  .replace('href="/app.css"', 'href="app.css"')
  .replace('<script type="module" src="/app.js"></script>', `<p style="position:fixed;right:12px;bottom:4px;z-index:30;font:12px sans-serif;opacity:.7">Demo with made-up data</p>
  <script src="demo.js"></script>
  <script type="module" src="app.js"></script>`);
writeFileSync(join(site, "index.html"), page);
