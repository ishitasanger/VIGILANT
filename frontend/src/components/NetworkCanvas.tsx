import { useEffect, useMemo } from 'react';
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow, useNodesState,
  type Edge as FlowEdge, type Node, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { Device, Edge } from '../types';

type DeviceData = { device: Device; incident: boolean; role?: 'source' | 'highlight' | 'dim' };
type DeviceNodeType = Node<DeviceData, 'device'>;

const ICON: Record<string, string> = { workstation: '🖥', server: '🗄', database: '🛢' };

function DeviceNode({ data, selected }: NodeProps<DeviceNodeType>) {
  const { device: d, incident, role } = data;
  return (
    <div className={`node status-${d.status ?? 'none'} ${role ?? ''} ${incident ? 'in-incident' : ''} ${selected ? 'selected' : ''}`}>
      <Handle type="target" position={Position.Left} />
      <strong>{ICON[d.type ?? ''] ?? '◻'} {d.name ?? d.id}</strong>
      <span>{d.id} · {d.ip ?? 'IP not provided'}</span>
      <span>{d.type ?? 'type unknown'} · {d.status ?? 'status unknown'}{incident ? ' · ⚠ alerts' : ''}</span>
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
    pos.set(d.id, { x: col * 290, y: row * 120 });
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
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.basis === 'observed' ? label : `${label} ${e.basis === 'inferred' ? 'potential' : 'basis not stated'}`.trim(),
      style: {
        stroke: color,
        strokeWidth: onPath(e) ? 3 : 1.5,
        strokeDasharray: e.basis === 'observed' ? undefined : '6 4',
        opacity: highlight && !onPath(e) ? 0.2 : 1,
      },
      markerEnd: { type: MarkerType.ArrowClosed, color },
      labelStyle: { fill: '#cbd5e1', fontSize: 10 },
      labelBgStyle: { fill: '#0f172a' },
    };
  });

  return (
    <>
      <div className="canvas">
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
