import { createContext, useContext, type ReactNode } from 'react';
import { api } from './api/client';
import { useResource, type Loaded } from './lib/hooks';
import type { Alert, Device, Graph, Incident } from './types';

interface Data {
  devices: Loaded<Device[]>;
  alerts: Loaded<Alert[]>;
  incidents: Loaded<Incident[]>;
  graph: Loaded<Graph>;
  /** Inventory record merged over the graph node, keyed by device id. */
  deviceMap: Map<string, Device>;
  openDevice: (id: string) => void;
}

const Ctx = createContext<Data | null>(null);

export function DataProvider({ openDevice, children }: { openDevice: (id: string) => void; children: ReactNode }) {
  const devices = useResource('devices', api.devices);
  const alerts = useResource('alerts', api.alerts);
  const incidents = useResource('incidents', api.incidents);
  const graph = useResource('graph', api.graph);

  const deviceMap = new Map<string, Device>();
  for (const d of [...(graph.data?.nodes ?? []), ...(devices.data ?? [])]) {
    const known = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
    deviceMap.set(d.id, { ...deviceMap.get(d.id), ...known } as Device);
  }

  return <Ctx.Provider value={{ devices, alerts, incidents, graph, deviceMap, openDevice }}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const value = useContext(Ctx);
  if (!value) throw new Error('useData must be used inside DataProvider');
  return value;
}

export const isActive = (i: Incident) => i.status === 'open' || i.status === 'investigating';

export const incidentsFor = (incidents: Incident[], deviceId: string) =>
  incidents.filter((i) => i.source_device_id === deviceId || i.device_ids.includes(deviceId));
