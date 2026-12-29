import type { Step } from "../../../src/steps.ts";

export type Route = { page: "overview" | "scripts" | "playbooks" | "projects" } | { page: "script"; key: string; node: string };

const ROUTE = /^#(overview|scripts|playbooks|projects|script\/(project|global)\/([^/]+)(?:\/([\d.]+))?)$/;

// Other hashes, such as the skip link, are not routes.
export function parseHash(hash: string): Route | null {
  if (!hash) return { page: "overview" }; // Back to the address first opened
  const match = ROUTE.exec(hash);
  if (!match) return null;
  const [, path, scope, name, node = "0"] = match;
  if (scope) return { page: "script", key: `${scope}/${name}`, node };
  return { page: path as "overview" | "scripts" | "playbooks" | "projects" };
}

// What the selected node ("2", or "2.0" for a failure) stands for.
export function pick(steps: Step[], node: string) {
  const [i, j] = node.split(".").map(Number);
  const step = steps[i] ?? steps[0];
  const stop = j === undefined ? undefined : steps[i]?.stops[j];
  if (stop) return { id: node, kind: "stop" as const, title: "Stop", note: stop.reason, from: stop.line, to: stop.line };
  return { id: steps[i] ? `${i}` : "0", kind: step.kind, title: step.title, note: step.note, from: step.start, to: step.end };
}
