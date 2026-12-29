import { useCallback, useEffect, useRef, useState } from "react";
import { Sidebar } from "./components/Sidebar.tsx";
import { Empty } from "./components/ui.tsx";
import { type ScriptItem, call, keyOf } from "./lib/api.ts";
import { replaceRoute, useRoute, useTheme } from "./lib/hooks.ts";
import { Overview } from "./pages/Overview.tsx";
import { Playbooks } from "./pages/Playbooks.tsx";
import { Projects } from "./pages/Projects.tsx";
import { ScriptPage } from "./pages/ScriptPage.tsx";
import { NO_FILTERS, Scripts } from "./pages/Scripts.tsx";

type Notice = { text: string; error?: boolean } | null;

export function App() {
  const route = useRoute();
  const [theme, toggleTheme] = useTheme();
  const [scripts, setScripts] = useState<ScriptItem[] | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [filters, setFilters] = useState(NO_FILTERS);

  const busy = useRef(false); // a double click must not send a change twice
  const report = useCallback((error: Error) => setNotice({ text: error.message, error: true }), []);
  const load = useCallback(async () => setScripts(await call<ScriptItem[]>("/api/scripts")), []);

  // Reload on every page change, so runs and new scripts show without a refresh.
  const where = route.page === "script" ? route.key : route.page;
  useEffect(() => {
    setNotice((current) => (current?.error ? null : current));
    load().catch(report);
  }, [where, load, report]);

  const change = useCallback(async (work: () => Promise<string>, message: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const hash = await work();
      await load();
      replaceRoute(hash);
      setNotice({ text: message });
    } catch (error) {
      // The file may be gone or changed outside the page, so refresh what is listed.
      await load().catch(() => {});
      report(error as Error);
    } finally {
      busy.current = false;
    }
  }, [load, report]);

  const script = route.page === "script" ? scripts?.find((item) => keyOf(item) === route.key) : undefined;

  function page() {
    if (!scripts) return notice?.error ? null : <Empty>Loading…</Empty>;
    if (route.page === "overview") return <Overview scripts={scripts} />;
    if (route.page === "projects") return <Projects onError={report} />;
    if (route.page === "playbooks") return <Playbooks onError={report} />;
    if (route.page === "script" && script) return <ScriptPage script={script} node={route.node} onChange={change} onError={report} />;
    // Also where a link to a deleted or renamed script lands.
    return <Scripts scripts={scripts} filters={filters} onFilters={setFilters} />;
  }

  return (
    <div className="flex min-h-screen flex-col md:h-screen md:flex-row">
      <a href="#main" className="sr-only z-20 rounded bg-panel px-3 py-1.5 focus:not-sr-only focus:absolute focus:top-2 focus:left-2">Skip to content</a>
      <Sidebar scripts={scripts ?? []} page={route.page} active={route.page === "script" ? route.key : undefined} theme={theme} onTheme={toggleTheme} />
      <main id="main" tabIndex={-1} className="relative min-w-0 flex-1 md:overflow-auto">
        <p role="status" className={notice ? `fixed top-3 left-1/2 z-10 -translate-x-1/2 rounded-md border bg-panel px-3 py-1.5 shadow-lg ${notice.error ? "border-danger text-danger" : "border-line"}` : "sr-only"}>
          {notice?.text}
        </p>
        {page()}
      </main>
    </div>
  );
}
