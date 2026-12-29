import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { assertName, projectRoot } from "./paths";
import { listPlaybooks } from "./playbooks";
import { deleteScript, findScript, listScripts, promoteScript, setDescription } from "./scripts";
import { knownProjects, usage } from "./state";
import { codeTokens, parseSteps } from "./steps";

const WEB = join(import.meta.dir, "..", "web", "dist");
const FILES: Record<string, string> = { "/": "index.html", "/app.js": "app.js", "/app.css": "app.css" };
const SECURITY = { "Content-Security-Policy": "default-src 'self'" };

const fail = (status: number, message: string) => Response.json({ error: message }, { status });
const done = () => new Response(null, { status: 204 });

function measure(path: string) {
  try {
    const code = readFileSync(path, "utf8");
    return { steps: parseSteps(code).length, tokens: codeTokens(code) };
  } catch {
    return { steps: 0, tokens: 0 };
  }
}

/** Project scripts of the other projects seen. Read-only: nothing here can change them. */
function otherProjects(cwd: string) {
  const here = projectRoot(cwd);
  return knownProjects()
    .filter((root) => root !== here && existsSync(root))
    .sort()
    .flatMap((root) => {
      try {
        const scripts = listScripts(root)
          .filter((script) => script.scope === "project")
          .map((script) => ({ ...script, ...usage(script.path) }));
        return scripts.length ? { root, scripts } : [];
      } catch {
        return []; // one unreadable project must not hide the rest
      }
    });
}

async function api(cwd: string, request: Request, path: string): Promise<Response> {
  if (path === "/api/scripts" && request.method === "GET") {
    try {
      return Response.json(
        listScripts(cwd).map((script) => ({ ...script, ...usage(script.path), ...measure(script.path) })),
      );
    } catch (error) {
      return fail(500, (error as Error).message);
    }
  }
  if (path === "/api/projects" && request.method === "GET") return Response.json(otherProjects(cwd));
  if (path === "/api/playbooks" && request.method === "GET") {
    try {
      return Response.json(listPlaybooks(cwd));
    } catch (error) {
      return fail(500, (error as Error).message);
    }
  }
  const [, , , scope, encoded, action] = path.split("/");
  if (scope !== "project" && scope !== "global") return fail(400, "unknown scope");
  let name: string;
  try {
    name = decodeURIComponent(encoded ?? "");
    assertName(name);
  } catch (error) {
    return fail(400, (error as Error).message);
  }

  try {
    const script = findScript(cwd, name, scope);
    if (action === "promote" && scope === "project" && request.method === "POST") promoteScript(cwd, name);
    else if (action) return fail(404, "not found");
    else if (request.method === "GET") {
      const code = readFileSync(script.path, "utf8");
      return Response.json({ code, steps: parseSteps(code) });
    }
    else if (request.method === "DELETE") deleteScript(cwd, name, scope);
    else if (request.method === "PATCH") {
      const { description } = (await request.json().catch(() => null)) ?? {};
      if (typeof description !== "string") return fail(400, "description must be text");
      setDescription(cwd, name, scope, description);
    } else return fail(405, "method not allowed");
    return done();
  } catch (error) {
    const { message } = error as Error;
    return fail(message.startsWith("no script") ? 404 : 409, message);
  }
}

export function startUi(cwd: string, port = 0): { url: string; stop(): void } {
  const token = crypto.randomUUID();
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      // Host check stops a website from reaching this server through DNS rebinding.
      const host = request.headers.get("host");
      if (host !== `127.0.0.1:${server.port}` && host !== `localhost:${server.port}`) return fail(403, "forbidden");
      if (pathname.startsWith("/api/")) {
        return request.headers.get("x-token") === token ? api(cwd, request, pathname) : fail(403, "forbidden");
      }
      if (pathname === "/favicon.ico") return done();
      const file = FILES[pathname];
      return file ? new Response(Bun.file(join(WEB, file)), { headers: SECURITY }) : fail(404, "not found");
    },
  });
  return { url: `http://127.0.0.1:${server.port}/?token=${token}`, stop: () => void server.stop(true) };
}
