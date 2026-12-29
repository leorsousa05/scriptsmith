import type { Script } from "../../../src/scripts.ts";
import type { Playbook } from "../../../src/playbooks.ts";
import type { Step } from "../../../src/steps.ts";

export type { Playbook, Step };
export type ScriptItem = Script & { count: number; lastRun: string | null; failures: number; broken: boolean; lastError: string; steps: number; tokens: number; days: Record<string, number> };
export type OtherProject = { root: string; scripts: (Script & { count: number; lastRun: string | null; broken: boolean })[] };
export type Detail = { code: string; steps: Step[] };

export const SCOPES = { project: "This project", global: "All projects" } as const;
export const keyOf = (script: Script) => `${script.scope}/${script.name}`;
export const hrefOf = (script: Script) => `#script/${keyOf(script)}`;
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

const token = new URLSearchParams(location.search).get("token") ?? "";

export async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, { method, headers: { "X-Token": token }, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) {
    const message = (await response.json().catch(() => ({}))).error ?? response.statusText;
    throw new Error(response.status === 403 ? 'This link expired. Open the one printed by "scriptsmith ui"' : message);
  }
  return (response.status === 204 ? null : await response.json()) as T;
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function ago(iso: string | null) {
  if (!iso) return "Never";
  const seconds = (Date.parse(iso) - Date.now()) / 1000;
  const units = [["day", 86400], ["hour", 3600], ["minute", 60]] as const;
  const [unit, size] = units.find(([, length]) => Math.abs(seconds) >= length) ?? (["second", 1] as const);
  return relative.format(Math.round(seconds / size), unit);
}
