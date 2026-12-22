import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { Empty, PageHeader, Panel, ScriptLink } from "../components/ui.tsx";
import { SCOPES, type ScriptItem, ago, keyOf } from "../lib/api.ts";

type SortKey = "name" | "steps" | "count" | "lastRun";
export type Filters = { query: string; scope: string; sort: { by: SortKey; down: boolean } };
export const NO_FILTERS: Filters = { query: "", scope: "", sort: { by: "count", down: true } };
const COLUMNS: [SortKey | null, string, string][] = [
  ["name", "Name", "text-left"],
  [null, "Scope", "text-left"],
  ["steps", "Steps", "text-right"],
  ["count", "Runs", "text-right"],
  ["lastRun", "Last run", "text-left"],
];

type Props = { scripts: ScriptItem[]; filters: Filters; onFilters: (filters: Filters) => void };

export function Scripts({ scripts, filters, onFilters }: Props) {
  const { query, scope, sort } = filters;

  const compare = (a: ScriptItem, b: ScriptItem) => {
    const left = a[sort.by] ?? "";
    const right = b[sort.by] ?? "";
    const order = typeof left === "number" ? left - (right as number) : left.localeCompare(right as string);
    return sort.down ? -order : order;
  };
  const shown = scripts
    .filter((script) => (!scope || script.scope === scope) && `${script.name} ${script.description}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort(compare);

  return (
    <>
      <PageHeader title="Scripts" />
      <div className="p-6">
        <Panel>
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
            <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-line px-2.5 focus-within:border-accent sm:max-w-xs">
              <Search size={14} className="text-mute" aria-hidden />
              <input type="search" name="q" autoComplete="off" spellCheck={false} value={query} onChange={(event) => onFilters({ ...filters, query: event.target.value })}
                placeholder="Search by name or description…" aria-label="Search scripts" className="min-w-0 flex-1 bg-transparent outline-none" />
            </label>
            <div role="group" aria-label="Scope" className="flex rounded-md border border-line p-0.5">
              {[["", "All"], ...Object.entries(SCOPES)].map(([value, label]) => (
                <button key={value} type="button" aria-pressed={scope === value} onClick={() => onFilters({ ...filters, scope: value })}
                  className="rounded px-2.5 py-1 text-mute aria-pressed:bg-ink aria-pressed:text-panel">
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-sunken text-xs text-mute">
                <tr>
                  {COLUMNS.map(([key, label, align]) => (
                    <th key={label} scope="col" className={`px-4 py-2 font-medium ${align}`}
                      aria-sort={key === sort.by ? (sort.down ? "descending" : "ascending") : undefined}>
                      {key ? (
                        <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={() => onFilters({ ...filters, sort: { by: key, down: sort.by === key ? !sort.down : key !== "name" } })}>
                          {label}
                          {sort.by === key && (sort.down ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />)}
                        </button>
                      ) : label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((script) => (
                  <tr key={keyOf(script)} className="hover:bg-sunken">
                    <td className="max-w-md px-4 py-2.5">
                      <ScriptLink script={script} className="font-semibold" />
                      {script.broken && <span className="ml-2 text-xs text-danger">Last run failed</span>}
                      <p className="truncate text-xs text-mute">{script.description || "No description"}</p>
                    </td>
                    <td className="px-4 py-2.5"><span className="rounded-full border border-line px-2 py-0.5 text-xs whitespace-nowrap">{SCOPES[script.scope]}</span></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{script.steps || <span className="text-mute">None</span>}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{script.count}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-mute">{ago(script.lastRun)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!shown.length && <Empty>{scripts.length ? "No script matches. Clear the search or pick another scope." : "No scripts yet. Claude saves one when a task is likely to come back."}</Empty>}
        </Panel>
      </div>
    </>
  );
}
