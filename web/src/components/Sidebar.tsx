import { FileCode2, FolderTree, Hammer, LayoutDashboard, ListChecks, Moon, Sun } from "lucide-react";
import { SCOPES, type ScriptItem, hrefOf, keyOf } from "../lib/api.ts";

type Props = { scripts: ScriptItem[]; page: string; active?: string; theme: string; onTheme: () => void };

const item = "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-slate-300 hover:bg-white/5 hover:text-white aria-[current=page]:bg-white/10 aria-[current=page]:text-white";

// The sidebar stays dark in both themes, so it reads as the frame around the work.
export function Sidebar({ scripts, page, active, theme, onTheme }: Props) {
  const ThemeIcon = theme === "dark" ? Sun : Moon;
  return (
    <div className="flex shrink-0 flex-col gap-1 bg-[#131920] p-3 text-slate-300 md:h-screen md:w-60">
      <a href="#overview" translate="no" className="mb-3 flex items-center gap-2 px-2 py-1 text-[15px] font-semibold text-white">
        <span className="grid size-7 place-items-center rounded-md bg-[#e0b44c] text-[#131920]"><Hammer size={16} aria-hidden /></span>
        Scriptsmith
      </a>
      <nav aria-label="Main" className="flex flex-wrap gap-1 md:flex-col md:flex-nowrap">
        <a href="#overview" className={item} aria-current={page === "overview" ? "page" : undefined}>
          <LayoutDashboard size={16} aria-hidden /> Overview
        </a>
        <a href="#scripts" className={item} aria-current={page === "scripts" ? "page" : undefined}>
          <FileCode2 size={16} aria-hidden /> Scripts
          <span className="ml-auto rounded bg-white/10 px-1.5 text-[11px] tabular-nums">{scripts.length}</span>
        </a>
        <a href="#playbooks" className={item} aria-current={page === "playbooks" ? "page" : undefined}>
          <ListChecks size={16} aria-hidden /> Playbooks
        </a>
        <a href="#projects" className={item} aria-current={page === "projects" ? "page" : undefined}>
          <FolderTree size={16} aria-hidden /> Other projects
        </a>
      </nav>

      <div className="mt-3 hidden min-h-0 flex-1 overflow-y-auto md:block">
        {Object.entries(SCOPES).map(([scope, title]) => {
          const group = scripts.filter((script) => script.scope === scope);
          if (!group.length) return null;
          return (
            <div key={scope} className="mb-3">
              <h2 className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">{title}</h2>
              <ul>
                {group.map((script) => (
                  <li key={script.name}>
                    <a href={hrefOf(script)} translate="no" className={`${item} font-mono text-xs break-all`} aria-current={active === keyOf(script) ? "page" : undefined}>
                      <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${script.broken ? "bg-red-400" : script.count ? "bg-emerald-400" : "bg-slate-600"}`} />
                      {script.name}
                      {script.broken && <span className="sr-only">, last run failed</span>}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <button type="button" onClick={onTheme} className={`${item} mt-auto`}>
        <ThemeIcon size={16} aria-hidden /> {theme === "dark" ? "Light theme" : "Dark theme"}
      </button>
    </div>
  );
}
