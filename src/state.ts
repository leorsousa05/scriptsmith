import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./paths";

// The second chance catches a task whose first nudge was ignored.
const NUDGE_AT = [3, 10];
const ROUTINE_LENGTH = 3;
const SESSIONS_KEPT = 20;
const COUNTS_KEPT = 5000;
const DAYS_KEPT = 90;
const PROJECTS_KEPT = 50;
const WINDOW = 8;
const STRUGGLE = 3;
const LOCK_STALE_MS = 5000;
const LOCK_WAIT_MS = 2000;

let held = false;

const isStale = (path: string) => Date.now() - statSync(path).mtimeMs > LOCK_STALE_MS;

// Behind a second folder, so that one waiter cannot remove the lock another has just taken.
function breakStale(lock: string): void {
  const guard = `${lock}.break`;
  try {
    mkdirSync(guard);
  } catch {
    if (isStale(guard)) rmdirSync(guard);
    return;
  }
  try {
    if (isStale(lock)) rmdirSync(lock);
  } finally {
    rmdirSync(guard);
  }
}

// Making a folder either succeeds or fails, so only one process at a time gets past it.
// shortcut: after LOCK_WAIT_MS the write goes ahead unlocked, as a hook must never hang.
function locked<T>(change: () => T): T {
  if (held) return change();
  const lock = join(dataDir(), "lock");
  mkdirSync(dataDir(), { recursive: true, mode: 0o700 });
  const deadline = Date.now() + LOCK_WAIT_MS;
  let owned = false;
  while (!owned && Date.now() < deadline) {
    try {
      mkdirSync(lock);
      owned = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") break; // waiting will not help
      try {
        if (isStale(lock)) breakStale(lock);
      } catch {} // the holder let go in the meantime
      Bun.sleepSync(5);
    }
  }
  held = true;
  try {
    return change();
  } finally {
    held = false;
    try {
      if (owned) rmdirSync(lock);
    } catch {} // taken over as stale; the change is already saved
  }
}

function read<T>(file: string): Record<string, T> {
  try {
    const data = JSON.parse(readFileSync(join(dataDir(), file), "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

// Renamed into place, so a reader never sees half a file.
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
export const recordRepeat = (root: string, signature: string): number => locked(() => countRepeat(root, signature));

function countRepeat(root: string, signature: string): number {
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
export const recordRoutine = (root: string, session: string, shape: string): number =>
  locked(() => addToRoutine(root, session, shape));

function addToRoutine(root: string, session: string, shape: string): number {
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

/**
 * Adds whether a command worked to the session's last few. Returns how many failed
 * when this success follows enough of them to have been a struggle, otherwise 0.
 */
export const recordOutcome = (session: string, ok: boolean): number =>
  locked(() => {
    const all = read<boolean[]>("outcomes.json");
    const history = [...(Array.isArray(all[session]) ? all[session] : []), ok].slice(-WINDOW);
    const failed = history.filter((worked) => worked === false).length;
    const struggled = ok && failed >= STRUGGLE;
    delete all[session]; // re-added last, so the oldest sessions are the ones dropped
    all[session] = struggled ? [] : history;
    write("outcomes.json", Object.fromEntries(Object.entries(all).slice(-SESSIONS_KEPT)));
    return struggled ? failed : 0;
  });

/** True the first time a session is told about this script. */
export const recordHint = (session: string, path: string): boolean =>
  locked(() => {
    const all = read<string[]>("hints.json");
    const told = Array.isArray(all[session]) ? all[session] : [];
    if (told.includes(path)) return false;
    delete all[session];
    all[session] = [...told, path];
    write("hints.json", Object.fromEntries(Object.entries(all).slice(-SESSIONS_KEPT)));
    return true;
  });

type Usage = { count: number; lastRun: string | null; failures: number; broken: boolean; lastError: string; days: Record<string, number> };
const UNUSED: Usage = { count: 0, lastRun: null, failures: 0, broken: false, lastError: "", days: {} };

// The file can be damaged or edited by hand, and the page adds these numbers up.
function complete(stored?: Usage): Usage {
  const days = stored?.days && typeof stored.days === "object" && !Array.isArray(stored.days) ? stored.days : {};
  return { ...UNUSED, ...stored, days: Object.fromEntries(Object.entries(days).filter(([, n]) => Number.isFinite(n))) };
}

export const usage = (path: string): Usage => complete(read<Usage>("usage.json")[path]);

const changeUsage = (change: (all: Record<string, Usage>) => boolean): void =>
  locked(() => {
    const all = read<Usage>("usage.json");
    if (change(all)) write("usage.json", all);
  });

const update = (path: string, change: (old: Usage) => Partial<Usage>) =>
  changeUsage((all) => {
    const old = complete(all[path]);
    all[path] = { ...old, ...change(old) };
    return true;
  });

// Reuses per local day. The first run belongs to writing the script, so it is not one.
function addReuse({ count, days }: Usage): Record<string, number> {
  if (!count) return days;
  const today = new Date().toLocaleDateString("sv"); // YYYY-MM-DD
  const next = { ...days, [today]: (days[today] ?? 0) + 1 };
  return Object.fromEntries(Object.entries(next).sort().slice(-DAYS_KEPT));
}

export const recordUse = (path: string) =>
  update(path, (old) => ({
    count: old.count + 1,
    days: addReuse(old),
    lastRun: new Date().toISOString(),
    broken: false,
    lastError: "",
  }));

/** True when this failure is the one that broke the script. */
export function recordFailure(path: string, lastError = ""): boolean {
  let newlyBroken = false;
  update(path, (old) => {
    newlyBroken = !old.broken;
    return { failures: old.failures + 1, broken: true, lastError };
  });
  return newlyBroken;
}

export const forgetUsage = (path: string): void =>
  changeUsage((all) => {
    if (!all[path]) return false;
    delete all[path];
    return true;
  });

export const moveUsage = (from: string, to: string): void =>
  changeUsage((all) => {
    if (!all[from]) return false;
    all[to] = all[from];
    delete all[from];
    return true;
  });

export const isMuted = (root: string): boolean => !!read<boolean>("muted.json")[hash(root)];

export const setMuted = (root: string, muted: boolean): void =>
  locked(() => {
    const all = read<boolean>("muted.json");
    if (muted) all[hash(root)] = true;
    else delete all[hash(root)];
    write("muted.json", all);
  });

// Paths, not hashes: the page shows the scripts of other projects, so it must be able to find them.
export const knownProjects = (): string[] => Object.keys(read<boolean>("projects.json"));

export function rememberProject(root: string): void {
  if (knownProjects().at(-1) === root) return; // already the latest: nothing to write
  locked(() => {
    const all = read<boolean>("projects.json");
    delete all[root];
    all[root] = true;
    write("projects.json", Object.fromEntries(Object.entries(all).slice(-PROJECTS_KEPT)));
  });
}
