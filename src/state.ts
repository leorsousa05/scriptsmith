import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./paths";

// The second chance catches a task whose first nudge was ignored.
const NUDGE_AT = [3, 10];
const ROUTINE_LENGTH = 3;
const SESSIONS_KEPT = 20;
const COUNTS_KEPT = 5000;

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

// Callers re-add the key they touch, so the least recently counted are the ones dropped.
const writeCounts = (counts: Record<string, number>) =>
  write("counts.json", Object.fromEntries(Object.entries(counts).slice(-COUNTS_KEPT)));

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

/** Counts one occurrence; returns the count when it is time to nudge, otherwise 0. */
export function recordRepeat(root: string, signature: string): number {
  const counts = read<number>("counts.json");
  const key = countKey(root, signature);
  const count = (Number(counts[key]) || 0) + 1;
  delete counts[key];
  counts[key] = count;
  writeCounts(counts);
  return NUDGE_AT.includes(count) ? count : 0;
}

const routineKey = (history: string[]) => `routine ${history.join(" ")}`;
const countKey = (root: string, signature: string) => hash(`${root}\0${signature}`);

// A B C repeated is also B C A and C A B: once one has nudged, the others must not.
function silenceRotations(root: string, history: string[]): void {
  const counts = read<number>("counts.json");
  for (let i = 1; i < history.length; i++) {
    const rotated = routineKey([...history.slice(i), ...history.slice(0, i)]);
    if (rotated !== routineKey(history)) counts[countKey(root, rotated)] = Math.max(...NUDGE_AT);
  }
  writeCounts(counts);
}

/** Adds a command to the session's history; counts the run of the last few, unless they are one command repeated. */
export function recordRoutine(root: string, session: string, shape: string): number {
  const all = read<string[]>("sessions.json");
  const history = [...(all[session] ?? []), hash(shape)].slice(-ROUTINE_LENGTH);
  delete all[session]; // re-added last, so the oldest sessions are the ones dropped
  const complete = history.length === ROUTINE_LENGTH && new Set(history).size > 1;
  const count = complete ? recordRepeat(root, routineKey(history)) : 0;
  if (count) silenceRotations(root, history);
  all[session] = history;
  write("sessions.json", Object.fromEntries(Object.entries(all).slice(-SESSIONS_KEPT)));
  return count;
}

type Usage = { count: number; lastRun: string | null; failures: number; broken: boolean; lastError: string };
const UNUSED: Usage = { count: 0, lastRun: null, failures: 0, broken: false, lastError: "" };

export const usage = (path: string): Usage => ({ ...UNUSED, ...read<Usage>("usage.json")[path] });

function update(path: string, change: (old: Usage) => Partial<Usage>): void {
  const all = read<Usage>("usage.json");
  const old = { ...UNUSED, ...all[path] };
  all[path] = { ...old, ...change(old) };
  write("usage.json", all);
}

export const recordUse = (path: string) =>
  update(path, (old) => ({ count: old.count + 1, lastRun: new Date().toISOString(), broken: false, lastError: "" }));

export const recordFailure = (path: string, lastError = "") =>
  update(path, (old) => ({ failures: old.failures + 1, broken: true, lastError }));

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
