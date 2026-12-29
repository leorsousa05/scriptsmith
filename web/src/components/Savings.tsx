import { type ScriptItem, keyOf, plural } from "../lib/api.ts";
import { savings } from "../lib/savings.ts";
import { Panel, ScriptLink } from "./ui.tsx";

const number = (value: number) => value.toLocaleString("en");

export function Savings({ scripts }: { scripts: ScriptItem[] }) {
  const { tokens, reuses, rows, trend } = savings(scripts);
  const total = trend.reduce((sum, day) => sum + day.count, 0);
  const most = Math.max(1, ...trend.map((day) => day.count));
  const busiest = trend.find((day) => day.count === most);
  const label = `Reuses in the last 30 days: ${total}.${busiest ? ` Busiest day: ${busiest.day}, ${busiest.count}.` : ""}`;

  return (
    <Panel title="Saved by Scriptsmith" className="lg:col-span-3">
      {reuses === 0 ? (
        <p className="px-4 py-6 text-mute">Nothing saved yet. Savings appear from a script's second run.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 px-4 py-3">
            <p>
              <span className="block text-3xl font-semibold tracking-tight tabular-nums">about {number(tokens)} tokens</span>
              <span className="text-mute">not rewritten (estimate), over {plural(reuses, "reuse")}</span>
            </p>
            <figure className="w-full max-w-sm">
              <div role="img" aria-label={label} className="flex h-16 items-end gap-px">
                {trend.map(({ day, count }) => (
                  <span key={day} title={`${day}: ${count}`} className={`flex-1 rounded-sm ${count ? "bg-accent" : "bg-sunken"}`} style={{ height: count ? `${(count / most) * 100}%` : "2px" }} />
                ))}
              </div>
              <figcaption className="flex justify-between text-xs text-mute">
                <span>{trend[0].day}</span>
                <span>Reuses per day</span>
                <span>Today</span>
              </figcaption>
            </figure>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {rows.slice(0, 10).map((row) => (
              <li key={keyOf(row.script)} className="flex items-center justify-between gap-3 px-4 py-2">
                <ScriptLink script={row.script} />
                <span className="text-right text-mute tabular-nums">{plural(row.reuses, "reuse")}, about {number(row.tokens)} tokens</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="border-t border-line px-4 py-2.5 text-xs text-mute">
        How this is counted: reuses (runs minus the first) × characters of code ÷ 4, without comments and blank lines, at the
        script's current size. Global scripts include runs from every project. Days are recorded from this version on, so
        older reuses appear only in the total. Reading a script before running it also costs tokens, which is not subtracted.
      </p>
    </Panel>
  );
}
