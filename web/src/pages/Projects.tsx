import { Empty, PageHeader, Panel } from "../components/ui.tsx";
import { type OtherProject, ago, plural } from "../lib/api.ts";
import { useLoaded } from "../lib/hooks.ts";

export function Projects({ onError }: { onError: (error: Error) => void }) {
  const projects = useLoaded<OtherProject[]>("/api/projects", onError);
  return (
    <>
      <PageHeader title="Other projects" />
      <div className="grid gap-4 p-6">
        {projects?.length === 0 && <Empty>No other project with saved scripts has been seen yet.</Empty>}
        {projects?.map((project) => (
          <Panel key={project.root} title={project.root.split("/").at(-1)}>
            <p translate="no" className="px-4 pt-3 font-mono text-xs break-all text-mute">{project.root}</p>
            <ul className="divide-y divide-line">
              {project.scripts.map((script) => (
                <li key={script.path} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p translate="no" className="font-mono font-semibold break-all">{script.name}</p>
                    <p className="text-xs break-words text-mute">{script.description || "No description"}</p>
                  </div>
                  <span className="text-right text-mute">
                    {plural(script.count, "run")}{script.lastRun ? `, last ${ago(script.lastRun)}` : ""}{script.broken ? ". Last run failed" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </>
  );
}
