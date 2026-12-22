import type { ReactNode } from "react";
import { PageHeader, Panel, ScriptLink } from "../components/ui.tsx";
import { type ScriptItem, ago, keyOf, plural } from "../lib/api.ts";

function Rows({ rows, empty }: { rows: [ScriptItem, ReactNode][]; empty: string }) {
  if (!rows.length) return <p className="px-4 py-6 text-mute">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map(([script, detail]) => (
        <li key={keyOf(script)} className="flex items-center justify-between gap-3 px-4 py-2.5">
          <ScriptLink script={script} />
          <span className="text-right text-mute">{detail}</span>
        </li>
      ))}
    </ul>
  );
}

export function Overview({ scripts }: { scripts: ScriptItem[] }) {
  const busiest = [...scripts].sort((a, b) => b.count - a.count);
  const most = Math.max(1, busiest[0]?.count ?? 0);
  const runs = scripts.reduce((sum, script) => sum + script.count, 0);
  const unused = scripts.filter((script) => !script.count).length;
  const marked = scripts.filter((script) => script.steps).length;
  const project = scripts.filter((script) => script.scope === "project").length;
  const recent = scripts.filter((script) => script.lastRun).sort((a, b) => b.lastRun!.localeCompare(a.lastRun!));

  const figures = [
    ["Scripts", scripts.length, `${project} in this project`],
    ["Runs", runs, runs ? `most: ${busiest[0].name}` : "nothing has run yet"],
    ["Never run", unused, unused ? "candidates to delete" : "every script has run"],
    ["With steps marked", `${scripts.length ? Math.round((marked / scripts.length) * 100) : 0}%`, `${marked} of ${plural(scripts.length, "script")}`],
  ];

  return (
    <>
      <PageHeader title="Overview" />
      <div className="grid gap-4 p-6 lg:grid-cols-3">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:col-span-3 lg:grid-cols-4">
          {figures.map(([label, value, note]) => (
            <div key={label} className="bg-panel px-4 py-3">
              <dt className="text-mute">{label}</dt>
              <dd className="text-3xl font-semibold tracking-tight tabular-nums">{value}</dd>
              <dd className="truncate text-xs text-mute">{note}</dd>
            </div>
          ))}
        </dl>

        <Panel title="Runs per script" className="lg:col-span-2">
          <ul className="px-4 py-2">
            {busiest.slice(0, 10).map((script) => (
              <li key={keyOf(script)} className="grid grid-cols-[minmax(0,11rem)_1fr_2.5rem] items-center gap-3 py-1.5">
                <ScriptLink script={script} className="truncate" />
                <span className="h-2.5 rounded-full bg-sunken">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${(script.count / most) * 100}%` }} />
                </span>
                <b className="text-right tabular-nums">{script.count}</b>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Last run">
          <Rows rows={recent.slice(0, 6).map((script) => [script, ago(script.lastRun)])} empty="No runs recorded yet." />
        </Panel>

        <Panel title="Needs attention" className="lg:col-span-3">
          <Rows
            rows={scripts
              .filter((script) => script.broken || !script.count || !script.steps)
              .map((script) => [script, [script.broken && "Last run failed", !script.count && !script.broken && "Never run", !script.steps && "No steps marked"].filter(Boolean).join(". ")])}
            empty={scripts.length ? "Every script has run and has steps." : "No scripts yet. Claude saves one when a task is likely to come back."}
          />
        </Panel>
      </div>
    </>
  );
}
