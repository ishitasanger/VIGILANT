import { createContext, useContext, type ReactNode } from 'react';
import { api } from './api/client';
import { useResource, type Loaded } from './lib/hooks';
import type { Alert, Device, Edge, Graph, Incident, SecurityEvent } from './types';

interface Data {
  devices: Loaded<Device[]>;
  alerts: Loaded<Alert[]>;
  incidents: Loaded<Incident[]>;
  graph: Loaded<Graph>;
  /** Inventory record merged over the graph node, keyed by device id. */
  deviceMap: Map<string, Device>;
  openDevice: (id: string) => void;
  events: Loaded<SecurityEvent[]>;
  /** True when the backend has no graph endpoint and it was built from events. */
  graphFromEvents: boolean;
  refresh: () => void;
}

/** Each event naming a source and a destination is one observed connection. */
export function graphFromRecords(devices: Device[], events: SecurityEvent[]): Graph {
  const byKey = new Map<string, string>();
  const ipOwners = new Map<string, string[]>();
  for (const d of devices) {
    byKey.set(d.id, d.id);
    if (d.ip) ipOwners.set(d.ip, [...(ipOwners.get(d.ip) ?? []), d.id]);
  }
  for (const [ip, owners] of ipOwners) {
    if (owners.length === 1) byKey.set(ip, owners[0]);
    // Duplicate IPs intentionally remain unresolved rather than being assigned arbitrarily.
  }
  const nodes = new Map(devices.map((d) => [d.id, d]));
  const node = (key: string) => {
    const id = byKey.get(key) ?? key;
    if (!nodes.has(id)) nodes.set(id, { id, ip: /^[\d.]+$|:/.test(id) ? id : undefined });
    return id;
  };
  const edges = new Map<string, Edge>();
  for (const e of events) {
    if (!e.source_device_id || !e.destination_device_id) continue;
    const source = node(e.source_device_id);
    const target = node(e.destination_device_id);
    const id = `${source}->${target}`;
    const old = edges.get(id);
    const ports = new Set([...(old?.port?.split(', ') ?? []), ...(e.destination_port ? [e.destination_port] : [])]);
    const port = [...ports].slice(0, 4).join(', ') || undefined;
    edges.set(id, { id, source, target, basis: 'inferred', port, count: (old?.count ?? 0) + 1 });
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

const Ctx = createContext<Data | null>(null);

export function DataProvider({ openDevice, children }: { openDevice: (id: string) => void; children: ReactNode }) {
  const devices = useResource('devices', api.devices);
  const rawAlerts = useResource('alerts', api.alerts);
  const events = useResource('events', api.events);
  const incidents = useResource('incidents', api.incidents);
  const served = useResource('graph', api.graph);
  const graphFromEvents = served.error?.status === 404 && !served.data;
  const graph: Loaded<Graph> = !graphFromEvents ? served
    : devices.data && events.data
      ? { data: graphFromRecords(devices.data, events.data), loading: false, reload: served.reload }
      : { error: devices.error ?? events.error, loading: devices.loading || events.loading, reload: () => { devices.reload(); events.reload(); } };

  const deviceMap = new Map<string, Device>();
  for (const d of [...(graph.data?.nodes ?? []), ...(devices.data ?? [])]) {
    const known = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
    deviceMap.set(d.id, { ...deviceMap.get(d.id), ...known } as Device);
  }

  // Backends that record IP addresses: point alerts at the matching device.
  const ipGroups = new Map<string, string[]>();
  for (const d of deviceMap.values()) if (d.ip) ipGroups.set(d.ip, [...(ipGroups.get(d.ip) ?? []), d.id]);
  const byIp = new Map([...ipGroups.entries()].flatMap(([ip, ids]) => {
    const owner = ids.length === 1 ? ids[0] : ids.find((id) => deviceMap.get(id)?.ipOwner);
    return owner ? [[ip, owner] as const] : [];
  }));
  const alerts: Loaded<Alert[]> = { ...rawAlerts, data: rawAlerts.data?.map((a) => ({ ...a, device_id: byIp.get(a.device_id ?? '') ?? a.device_id })) };
  const toId = (v?: string) => byIp.get(v ?? '') ?? v;
  const namedEvents: Loaded<SecurityEvent[]> = { ...events, data: events.data?.map((e) => ({ ...e, source_device_id: toId(e.source_device_id), destination_device_id: toId(e.destination_device_id) })) };
  const refresh = () => { devices.reload(); rawAlerts.reload(); events.reload(); incidents.reload(); served.reload(); };

  return <Ctx.Provider value={{ devices, alerts, events: namedEvents, incidents, graph, graphFromEvents, deviceMap, openDevice, refresh }}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const value = useContext(Ctx);
  if (!value) throw new Error('useData must be used inside DataProvider');
  return value;
}

export const isActive = (i: Incident) => i.status === 'open' || i.status === 'investigating';

export const incidentsFor = (incidents: Incident[], deviceId: string) =>
  incidents.filter((i) => i.source_device_id === deviceId || i.device_ids.includes(deviceId));
