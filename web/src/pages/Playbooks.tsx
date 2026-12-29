import { Empty, PageHeader, Panel } from "../components/ui.tsx";
import type { Playbook } from "../lib/api.ts";
import { useLoaded } from "../lib/hooks.ts";

// Judgment and stops stand out by label and border, not by colour alone.
const KINDS = {
  script: ["Script", "border-line"],
  judge: ["Claude judges", "border-accent border-dashed"],
  stop: ["Waits for you", "border-danger"],
};

export function Playbooks({ onError }: { onError: (error: Error) => void }) {
  const playbooks = useLoaded<Playbook[]>("/api/playbooks", onError);
  return (
    <>
      <PageHeader title="Playbooks" />
      <div className="grid gap-4 p-6">
        {playbooks?.length === 0 && <Empty>No playbooks in this project. Ask Claude with /scriptsmith:playbook and the job.</Empty>}
        {playbooks?.map((playbook) => (
          <Panel key={playbook.name} title={playbook.name}>
            {playbook.description && <p className="px-4 pt-3 text-mute">{playbook.description}</p>}
            <ol className="flex flex-col gap-2 p-4">
              {playbook.steps.map((step, i) => (
                <li key={i} className={`rounded-md border-2 px-3 py-2 ${KINDS[step.kind][1]}`}>
                  <p className="text-xs text-mute">{i + 1}. {KINDS[step.kind][0]}</p>
                  <p className="font-semibold break-words">{step.title}</p>
                  {step.note && <p className="break-words text-mute">{step.note}</p>}
                </li>
              ))}
            </ol>
          </Panel>
        ))}
      </div>
    </>
  );
}
