import { useEffect, useMemo } from 'react';
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow, useNodesState,
  type Edge as FlowEdge, type Node, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { Device, Edge } from '../types';

type DeviceData = { device: Device; incident: boolean; role?: 'source' | 'highlight' | 'dim'; flow?: boolean; hops?: number };
type DeviceNodeType = Node<DeviceData, 'device'>;

const ICON: Record<string, string> = {
  workstation: 'M4 5h16v11H4zM2 19h20',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
  database: 'M5 6c0-4 14-4 14 0s-14 4-14 0v12c0 4 14 4 14 0V6M5 12c0 4 14 4 14 0',
};
const UNKNOWN = 'M9 8c0-4 7-4 7 0 0 3-4 3-4 7M12 19h.01';

function DeviceNode({ data, selected }: NodeProps<DeviceNodeType>) {
  const { device: d, incident, role, flow, hops } = data;
  const tag = !flow ? '' : role === 'source' ? 'Source' : role === 'highlight' ? 'On path' : hops ? `${hops} ${hops === 1 ? 'hop' : 'hops'}` : '';
  return (
    <div className={`node status-${d.status ?? 'none'} ${role ?? ''} ${incident ? 'in-incident' : ''} ${selected ? 'selected' : ''}`}>
      <Handle type="target" position={Position.Left} />
      <svg className="node-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[d.type ?? ''] ?? UNKNOWN} /></svg>
      <strong>{d.name ?? d.id}</strong>
      <span>{d.id} · {d.ip ?? 'IP not provided'}</span>
      <span>{d.type ?? 'type unknown'} · {d.status ?? 'status unknown'}{incident ? ' · ⚠ alerts' : ''}</span>
      {tag && <em className="node-tag">{tag}</em>}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { device: DeviceNode };
const COLUMN: Record<string, number> = { workstation: 0, server: 1, database: 2 };

/** Deterministic columns: by hop depth when given, otherwise by device type. */
function layout(devices: Device[], depth?: Map<string, number>) {
  const rows = new Map<number, number>();
  const pos = new Map<string, { x: number; y: number }>();
  for (const d of [...devices].sort((a, b) => a.id.localeCompare(b.id))) {
    const col = depth ? depth.get(d.id) ?? 0 : COLUMN[d.type ?? ''] ?? 3;
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    pos.set(d.id, { x: col * (depth ? 470 : 290), y: row * (depth ? 230 : 150) });
  }
  return pos;
}

export default function NetworkCanvas({ devices, edges, incidentIds, sourceId, highlight, depth, onSelect }: {
  devices: Device[];
  edges: Edge[];
  incidentIds: Set<string>;
  sourceId?: string;
  /** Ordered device ids of a selected path; everything else is dimmed. */
  highlight?: string[];
  depth?: Map<string, number>;
  onSelect: (id: string) => void;
}) {
  const build = (old: DeviceNodeType[]): DeviceNodeType[] => {
    const pos = layout(devices, depth);
    const previous = new Map(old.map((n) => [n.id, n]));
    return devices.map((device) => ({
      ...previous.get(device.id), // keeps measured size and dragged position
      id: device.id,
      type: 'device' as const,
      position: depth ? pos.get(device.id)! : previous.get(device.id)?.position ?? pos.get(device.id)!,
      data: {
        device,
        incident: incidentIds.has(device.id),
        flow: !!depth,
        hops: depth?.get(device.id),
        role: device.id === sourceId ? 'source' : highlight ? (highlight.includes(device.id) ? 'highlight' : 'dim') : undefined,
      },
    }));
  };
  // Start with real nodes so that fitView has something to fit.
  const [nodes, setNodes, onNodesChange] = useNodesState<DeviceNodeType>(useMemo(() => build([]), []));
  useEffect(() => setNodes(build), [devices, incidentIds, sourceId, highlight, depth, setNodes]);

  const onPath = (e: Edge) => highlight?.some((id, i) => id === e.source && highlight[i + 1] === e.target);
  const flowEdges: FlowEdge[] = edges.map((e) => {
    const color = onPath(e) ? '#f97316' : e.basis === 'observed' ? '#64748b' : '#a78bfa';
    const label = [e.protocol, e.port].filter(Boolean).join('/');
    const full = e.basis === 'observed' ? label : `${label} ${e.basis === 'inferred' ? 'potential' : 'basis not stated'}`.trim();
    // Long port lists are shortened on screen; hovering the label shows the full text.
    const ports = label.split(', ');
    const short = ports.length > 4 ? full.replace(label, `${ports.slice(0, 3).join(', ')} +${ports.length - 3} more`) : full;
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      label: <><title>{full}</title>{short}</>,
      style: {
        stroke: color,
        strokeWidth: onPath(e) ? 3 : 1.5,
        strokeDasharray: e.basis === 'observed' ? undefined : '6 4',
        opacity: highlight && !onPath(e) ? 0.2 : 1,
      },
      markerEnd: { type: MarkerType.ArrowClosed, color },
      labelStyle: { fill: '#cbd5e1', fontSize: 10 },
      labelBgStyle: { fill: '#0b1733' },
      labelBgPadding: [8, 5],
      labelBgBorderRadius: 8,
    };
  });

  return (
    <>
      <div className={`canvas ${depth ? (highlight ? 'flow' : 'flow radius') : ''}`}>
        <ReactFlow
          key={devices.map((d) => d.id).join()}
          nodes={nodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onNodeClick={(_, n) => onSelect(n.id)}
          nodesConnectable={false}
          deleteKeyCode={null}
          colorMode="dark"
          fitView
          minZoom={0.2}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <div className="legend">
        <span><i className="swatch status-normal" />Normal</span>
        <span><i className="swatch status-suspicious" />Suspicious</span>
        <span><i className="swatch status-contained" />Contained</span>
        <span><i className="swatch status-none" />Other / unknown status</span>
        <span>⚠ Has alerts or an active incident</span>
        <span><i className="line" />Observed connection (arrow = direction)</span>
        <span><i className="line dashed" />Potential / basis not stated</span>
        {highlight && <span><i className="line path" />Selected path</span>}
      </div>
    </>
  );
}
