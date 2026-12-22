import { Background, Controls, type Edge, Handle, MarkerType, MiniMap, type Node, type NodeProps, Position, ReactFlow, type ReactFlowInstance } from "@xyflow/react";
import { ArrowDownToLine, FileText, type LucideIcon, Sigma, Table2, X } from "lucide-react";
import { useMemo, useRef } from "react";
import type { Step } from "../lib/api.ts";

export const KINDS = {
  input: { name: "Input", icon: ArrowDownToLine, color: "var(--straw)" },
  read: { name: "Read", icon: FileText, color: "var(--bronze)" },
  process: { name: "Process", icon: Sigma, color: "var(--purple)" },
  output: { name: "Output", icon: Table2, color: "var(--blue)" },
  stop: { name: "Failure", icon: X, color: "var(--red)" },
} satisfies Record<string, { name: string; icon: LucideIcon; color: string }>;

type Kind = keyof typeof KINDS;
type StepNode = Node<{ kind: Kind; title: string; note: string }, "step">;

const PITCH = 210;
const FIT = { minZoom: 0.85, maxZoom: 1.2, padding: 0.15 };

// An n8n-style square tile. Steps are labelled above, so failure lines drop without crossing text.
function Tile({ data, selected }: NodeProps<StepNode>) {
  const Icon = KINDS[data.kind].icon;
  const stop = data.kind === "stop";
  return (
    <div className={`k-${data.kind} flex w-40 cursor-pointer items-center text-center ${stop ? "flex-col" : "flex-col-reverse"}`} title={data.note ? `${data.title}: ${data.note}` : data.title}>
      <div className={`relative grid place-items-center rounded-2xl border-2 bg-panel text-(--c) shadow-sm ${stop ? "size-14" : "size-20"} ${selected ? "border-(--c) ring-4 ring-(--c)/25" : "border-line"}`}>
        <Handle type="target" position={Position.Left} isConnectable={false} />
        <Icon size={stop ? 22 : 30} strokeWidth={1.75} aria-hidden />
        <Handle type="source" id="out" position={Position.Right} isConnectable={false} />
        <Handle type="source" id="fail" position={Position.Bottom} isConnectable={false} />
      </div>
      <div className={`w-full ${stop ? "mt-2" : "mb-2"}`}>
        <strong className="block truncate font-semibold">{data.title}</strong>
        {/* A fixed height keeps every tile on one line, with or without a note. */}
        <span className="block h-4 truncate text-xs text-mute">{data.note}</span>
      </div>
    </div>
  );
}

const nodeTypes = { step: Tile };

function graph(steps: Step[], selected: string) {
  const nodes: StepNode[] = [];
  const edges: Edge[] = [];
  const add = (id: string, x: number, y: number, kind: Kind, title: string, note: string) =>
    nodes.push({ id, type: "step", position: { x, y }, selected: id === selected, data: { kind, title, note }, ariaLabel: `${KINDS[kind].name}: ${title}. ${note}` });
  const arrow = { type: MarkerType.ArrowClosed, width: 18, height: 18 };

  steps.forEach((step, i) => {
    add(`${i}`, i * PITCH, 0, step.kind, step.title, step.note);
    if (i) edges.push({ id: `e${i}`, source: `${i - 1}`, sourceHandle: "out", target: `${i}`, markerEnd: arrow });
    step.stops.forEach((stop, j) => {
      add(`${i}.${j}`, i * PITCH + 70, 170 + j * 120, "stop", "Stop", stop.reason);
      edges.push({ id: `f${i}.${j}`, source: `${i}`, sourceHandle: "fail", target: `${i}.${j}`, type: "smoothstep", style: { stroke: "var(--red)", strokeDasharray: "5 4" } });
    });
  });
  return { nodes, edges };
}

export function Workflow({ steps, selected, onSelect }: { steps: Step[]; selected: string; onSelect: (id: string) => void }) {
  const { nodes, edges } = useMemo(() => graph(steps, selected), [steps, selected]);
  const box = useRef<HTMLDivElement>(null);
  // Too wide to read all at once: start at the selected step, not in the middle.
  const start = (flow: ReactFlowInstance<StepNode>) => {
    const node = nodes.find((item) => item.id === selected);
    if (!node || !box.current || steps.length * PITCH * FIT.minZoom <= box.current.clientWidth) flow.fitView(FIT);
    else flow.setViewport({ x: 24 - node.position.x * FIT.minZoom, y: 40, zoom: FIT.minZoom });
  };
  // React Flow focuses its own node wrapper, so Enter and Space are read here.
  const onKeyDown = (event: React.KeyboardEvent) => {
    const id = (event.target as HTMLElement).closest<HTMLElement>(".react-flow__node")?.dataset.id;
    if (!id || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    onSelect(id);
  };
  return (
    <div ref={box} className="h-full">
    <ReactFlow
      onInit={start}
      onKeyDown={onKeyDown}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={(_, node) => onSelect(node.id)}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      fitViewOptions={FIT}
      minZoom={0.3}
      maxZoom={2}
    >
      <Background gap={20} />
      <Controls showInteractive={false} />
      {nodes.length > 8 && <MiniMap pannable zoomable nodeColor={(node) => KINDS[(node as StepNode).data.kind].color} />}
    </ReactFlow>
    </div>
  );
}
