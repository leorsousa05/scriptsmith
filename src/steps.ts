const KINDS = ["input", "read", "process", "output"] as const;
// Only the prefix is matched: overlapping repeats here would let one long line hang the server.
const STEP = /^\s*# step\[(\w+)\]:([^]*)$/;
const STOP = /^\s*# stop:([^]*)$/;

export type Stop = { line: number; reason: string };
export type Step = {
  kind: (typeof KINDS)[number];
  title: string;
  note: string;
  start: number;
  end: number;
  stops: Stop[];
};

/** The workflow a script declares in its comments, in file order, with 1-based lines. */
export function parseSteps(code: string): Step[] {
  const lines = code.replace(/\r?\n$/, "").split(/\r?\n/);
  const steps: Step[] = [];
  lines.forEach((text, i) => {
    const step = STEP.exec(text);
    const stop = STOP.exec(text);
    const current = steps.at(-1);
    if (step) {
      const [, kind, text] = step;
      const bar = text.indexOf("|");
      const title = (bar < 0 ? text : text.slice(0, bar)).trim();
      const note = bar < 0 ? "" : text.slice(bar + 1).trim();
      const known = KINDS.find((k) => k === kind) ?? "process";
      steps.push({ kind: known, title, note, start: i + 1, end: i + 1, stops: [] });
    } else if (current) {
      current.end = i + 1;
      if (stop) current.stops.push({ line: Math.min(i + 2, lines.length), reason: stop[1].trim() });
    }
  });
  return steps;
}

/** A rough size of the code in tokens, without comments and blank lines. */
// shortcut: docstrings count as code, and `#` lines inside a string do not.
export function codeTokens(code: string): number {
  const lines = code.split(/\r?\n/).filter((line) => !/^\s*(#|$)/.test(line));
  return Math.round(lines.join("").length / 4);
}
