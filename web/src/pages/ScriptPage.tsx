import { ArrowUpToLine, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { CodeView } from "../components/CodeView.tsx";
import { KINDS, Workflow } from "../components/Workflow.tsx";
import { Button, Empty, PageHeader, Panel } from "../components/ui.tsx";
import { type Detail, SCOPES, type ScriptItem, type Step, ago, call, keyOf, plural } from "../lib/api.ts";
import { replaceRoute } from "../lib/hooks.ts";

type Props = {
  script: ScriptItem;
  node: string;
  /** Runs a change, reloads the list, goes to the returned hash and reports the message. */
  onChange: (work: () => Promise<string>, message: string) => void;
  onError: (error: Error) => void;
};

const WHOLE: Step = { kind: "process", title: "Whole script", note: "No steps marked", start: 1, end: 0, stops: [] };

// What the selected node ("2", or "2.0" for a failure) stands for.
function pick(steps: Step[], node: string) {
  const [i, j] = node.split(".").map(Number);
  const step = steps[i] ?? steps[0];
  const stop = j === undefined ? undefined : steps[i]?.stops[j];
  if (stop) return { id: node, kind: "stop" as const, title: "Stop", note: stop.reason, from: stop.line, to: stop.line };
  return { id: steps[i] ? `${i}` : "0", kind: step.kind, title: step.title, note: step.note, from: step.start, to: step.end };
}

export function ScriptPage({ script, node, onChange, onError }: Props) {
  const key = keyOf(script);
  const [loaded, setLoaded] = useState<(Detail & { key: string }) | null>(null);
  const [description, setDescription] = useState(script.description);

  const [failed, setFailed] = useState("");

  // Only a real change resets the field: list reloads must not wipe what is being typed.
  useEffect(() => setDescription(script.description), [key, script.description]);

  // The list object is new after every change, which reloads the code as well.
  useEffect(() => {
    let stale = false; // a slower answer for an earlier script must not win
    call<Detail>(`/api/scripts/${key}`).then(
      (detail) => {
        if (stale) return;
        setLoaded({ ...detail, key });
        setFailed("");
      },
      (error) => {
        if (stale) return;
        setFailed(key);
        onError(error);
      },
    );
    return () => {
      stale = true;
    };
  }, [script, key, onError]);

  if (loaded?.key !== key) return <Empty>{failed === key ? "This script could not be opened." : "Loading…"}</Empty>;

  const marked = loaded.steps.length > 0;
  const steps = marked ? loaded.steps : [WHOLE];
  const chosen = pick(steps, node);
  const lines = chosen.from === chosen.to ? `line ${chosen.from}` : `lines ${chosen.from} to ${chosen.to}`;

  return (
    <div className="flex flex-col lg:h-full">
      <PageHeader title={<span translate="no" className="font-mono">{script.name}</span>} above={<a href="#scripts" className="text-xs text-mute hover:text-accent">Scripts /</a>}>
        <p className="mr-auto flex flex-wrap gap-1.5 text-xs">
          {[SCOPES[script.scope], marked ? plural(steps.length, "step") : "No steps marked", plural(script.count, "run"), script.lastRun ? `Last run ${ago(script.lastRun)}` : "Never run"].map((fact) => (
            <span key={fact} className="rounded-full border border-line px-2 py-0.5">{fact}</span>
          ))}
        </p>
        <div className="flex gap-2">
          {script.scope === "project" && (
            <Button onClick={() => onChange(async () => {
              await call(`/api/scripts/${key}/promote`, "POST");
              return `#script/global/${script.name}`;
            }, "Moved to global")}>
              <ArrowUpToLine size={14} aria-hidden /> Move to global
            </Button>
          )}
          <Button variant="danger" onClick={() => {
            if (!confirm(`Delete ${script.name}? The file is removed from disk.`)) return;
            onChange(async () => {
              await call(`/api/scripts/${key}`, "DELETE");
              return "#scripts";
            }, "Script deleted");
          }}>
            <Trash2 size={14} aria-hidden /> Delete script
          </Button>
        </div>
      </PageHeader>

      <div className="relative h-[55vh] shrink-0 border-b border-line lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink">
        {/* A new key per script fits the view again. */}
        <Workflow key={key} steps={steps} selected={chosen.id} onSelect={(id) => replaceRoute(`#script/${key}/${id}`)} />
      </div>

      <div className="grid gap-4 p-4 lg:h-[42%] lg:shrink-0 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title="Code" className="h-80 lg:h-auto lg:min-h-0">
          <CodeView code={loaded.code} from={marked ? chosen.from : 0} to={marked ? chosen.to : -1} kind={chosen.kind} />
        </Panel>

        <Panel title="Details" className="lg:min-h-0">
          <div className="space-y-4 overflow-auto p-4">
            <div aria-live="polite" className={`k-${chosen.kind} border-l-3 border-(--c) pl-3`}>
              <h3 className="font-semibold break-words">{chosen.title}</h3>
              <p className="text-xs text-mute">{marked ? `${KINDS[chosen.kind].name} step, ${lines}` : "No steps marked"}</p>
              <p className="break-words">{marked ? chosen.note : `Ask Claude to add step markers to ${script.name} to see its workflow.`}</p>
            </div>
            <form onSubmit={(event) => {
              event.preventDefault();
              onChange(async () => {
                await call(`/api/scripts/${key}`, "PATCH", { description });
                return location.hash;
              }, "Description saved");
            }}>
              <label htmlFor="description" className="mb-1 block text-xs text-mute">Description</label>
              <div className="flex gap-2">
                <input id="description" name="description" maxLength={200} autoComplete="off" required value={description}
                  onChange={(event) => setDescription(event.target.value)} className="h-8 min-w-0 flex-1 rounded-md border border-line bg-panel px-2.5" />
                <Button type="submit" variant="primary">Save</Button>
              </div>
            </form>
            <dl className="space-y-2 text-xs">
              <div><dt className="text-mute">Usage</dt><dd className="font-mono break-all">{script.usage || "Not given"}</dd></div>
              <div><dt className="text-mute">File</dt><dd translate="no" className="font-mono break-all">{script.path}</dd></div>
            </dl>
          </div>
        </Panel>
      </div>
    </div>
  );
}
