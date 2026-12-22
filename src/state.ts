import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./paths";

const THRESHOLD = 3;

function read<T>(file: string): Record<string, T> {
  try {
    const data = JSON.parse(readFileSync(join(dataDir(), file), "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

// shortcut: no lock, two sessions writing at once can lose one count; add a lock if counts matter more.
function write(file: string, data: object): void {
  mkdirSync(dataDir(), { recursive: true, mode: 0o700 });
  const temp = join(dataDir(), `${file}.${process.pid}`);
  writeFileSync(temp, JSON.stringify(data), { mode: 0o600 });
  renameSync(temp, join(dataDir(), file));
}

/** Counts one occurrence; true only on the call that reaches the threshold. */
export function recordRepeat(root: string, signature: string): boolean {
  const counts = read<number>("counts.json");
  const key = createHash("sha256").update(`${root}\0${signature}`).digest("hex");
  counts[key] = (Number(counts[key]) || 0) + 1;
  write("counts.json", counts);
  return counts[key] === THRESHOLD;
}

type Usage = { count: number; lastRun: string | null; failures: number; broken: boolean };
const UNUSED: Usage = { count: 0, lastRun: null, failures: 0, broken: false };

export const usage = (path: string): Usage => ({ ...UNUSED, ...read<Usage>("usage.json")[path] });

function update(path: string, change: (old: Usage) => Partial<Usage>): void {
  const all = read<Usage>("usage.json");
  const old = { ...UNUSED, ...all[path] };
  all[path] = { ...old, ...change(old) };
  write("usage.json", all);
}

export const recordUse = (path: string) =>
  update(path, (old) => ({ count: old.count + 1, lastRun: new Date().toISOString(), broken: false }));

export const recordFailure = (path: string) => update(path, (old) => ({ failures: old.failures + 1, broken: true }));

export function forgetUsage(path: string): void {
  const all = read<Usage>("usage.json");
  if (!all[path]) return;
  delete all[path];
  write("usage.json", all);
}

export function moveUsage(from: string, to: string): void {
  const all = read<Usage>("usage.json");
  if (!all[from]) return;
  all[to] = all[from];
  delete all[from];
  write("usage.json", all);
}
