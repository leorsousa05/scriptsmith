import type { ScriptItem } from "./api.ts"; // types only: api.ts needs a browser

const DAYS_SHOWN = 30;

/** An estimate of the code that did not have to be written again. */
export function savings(scripts: ScriptItem[], today = new Date()) {
  const rows = scripts
    .filter((script) => script.count > 1)
    .map((script) => ({ script, reuses: script.count - 1, tokens: (script.count - 1) * script.tokens }))
    .sort((a, b) => b.tokens - a.tokens);
  const trend = Array.from({ length: DAYS_SHOWN }, (_, i) => {
    // Built from calendar parts: stepping 24 hours back breaks where clocks change.
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DAYS_SHOWN - 1 - i));
    const day = date.toLocaleDateString("sv");
    return { day, count: scripts.reduce((sum, script) => sum + (script.days[day] ?? 0), 0) };
  });
  return {
    tokens: rows.reduce((sum, row) => sum + row.tokens, 0),
    reuses: rows.reduce((sum, row) => sum + row.reuses, 0),
    rows,
    trend,
  };
}
