// Single API client. Every screen gets data from here.
import * as A from './adapters';
import * as fx from './mock/data';

export type Resource =
  | 'devices' | 'alerts' | 'events' | 'incidents' | 'evidence'
  | 'graph' | 'analysis' | 'responses' | 'verification';

const env: Record<string, string | undefined> = (import.meta as any).env ?? {};
const ALL: Resource[] = ['devices', 'alerts', 'events', 'incidents', 'evidence', 'graph', 'analysis', 'responses', 'verification'];

export const mockedResources: Resource[] =
  env.VITE_DATA_MODE === 'mock'
    ? ALL
    : ALL.filter((r) => (env.VITE_MOCK_RESOURCES ?? '').split(',').map((s) => s.trim()).includes(r));
export const isMock = (r: Resource) => mockedResources.includes(r);
export const pollMs = Number(env.VITE_POLL_MS) || 10000;

export class ApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

async function http(path: string, init?: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, signal: AbortSignal.timeout(8000) });
  } catch {
    throw new ApiError(`Cannot reach the backend (${path})`);
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = (await res.json()).detail ?? detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(`${res.status} ${typeof detail === 'string' ? detail : JSON.stringify(detail)} (${path})`, res.status);
  }
  try {
    return await res.json();
  } catch {
    // Usually the dev server returning HTML because /api is not proxied.
    throw new ApiError(`Backend did not return JSON (${path})`, res.status);
  }
}

async function get(resource: Resource, path: string, mock: () => unknown): Promise<unknown> {
  if (!isMock(resource)) return http(path);
  const body = mock();
  if (body === undefined) throw new ApiError(`404 No development fixture (${path})`, 404);
  return structuredClone(body);
}

const enc = encodeURIComponent;

export const api = {
  devices: async () => A.list(await get('devices', '/api/devices', () => fx.devices), 'devices').map(A.toDevice),
  alerts: async () => A.list(await get('alerts', '/api/alerts', () => fx.alerts), 'alerts').map(A.toAlert),
  events: async () => A.list(await get('events', '/api/events', () => fx.events), 'events').map(A.toEvent),
  incidents: async () => A.list(await get('incidents', '/api/incidents', () => fx.incidents), 'incidents').map(A.toIncident),
  incident: async (id: string) =>
    A.toIncident((await get('incidents', `/api/incidents/${enc(id)}`, () => fx.incidents.find((i) => i.id === id))) as any),
  evidence: async (id: string) =>
    A.list(await get('evidence', `/api/evidence/${enc(id)}`, () => fx.evidence[id] ?? []), 'evidence')
      .map(A.toEvidence)
      .map((e) => ({ ...e, incident_id: e.incident_id ?? id })),
  graph: async () => A.toGraph(await get('graph', '/api/network/graph', () => fx.graph)),
  analysis: async (id: string) =>
    A.toAnalysis(await get('analysis', `/api/incidents/${enc(id)}/analysis`, () => fx.analysis[id]), id),
  responses: async (id: string) =>
    A.list(await get('responses', `/api/incidents/${enc(id)}/responses`, () => fx.responses[id] ?? []), 'responses').map(A.toResponse),
  verification: async (responseId: string) =>
    A.toVerification(
      await get('verification', `/api/responses/${enc(responseId)}/verification`, () => ({
        response_id: responseId,
        status: 'not_verified',
        summary: 'Development mock: no action was executed, so there is nothing to verify.',
        checks: [],
      })),
      responseId,
    ),
  /** PROPOSED endpoint (see docs/API_CONTRACT.md). Sent once, never retried. */
  decide: async (responseId: string, decision: 'approve' | 'reject', analyst: string): Promise<void> => {
    if (isMock('responses')) {
      const found = Object.values(fx.responses).flat().find((r) => r.id === responseId);
      if (!found) throw new ApiError('404 Unknown response', 404);
      found.status = decision === 'approve' ? 'approved' : 'rejected';
      return;
    }
    await http(`/api/responses/${enc(responseId)}/${decision}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analyst }),
    });
  },
};
