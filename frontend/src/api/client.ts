
// Single API client. Every screen gets data from here.
import * as A from './adapters';
import * as fx from './mock/data';

export type Resource =
  | 'devices' | 'alerts' | 'events' | 'incidents' | 'evidence'
  | 'graph' | 'analysis' | 'responses' | 'verification';

const env: Record<string, string | undefined> =
  (import.meta as any).env ?? {};

// Deployed FastAPI backend on Render.
// Vercel environment variable can override this URL.
const API_BASE_URL = (
  env.VITE_API_BASE_URL ||
  'https://vigilant-backend-3u8t.onrender.com'
).replace(/\/+$/, '');

const ALL: Resource[] = [
  'devices', 'alerts', 'events', 'incidents', 'evidence',
  'graph', 'analysis', 'responses', 'verification'
];

export const mockedResources: Resource[] =
  env.VITE_DATA_MODE === 'mock'
    ? ALL
    : ALL.filter((r) =>
        (env.VITE_MOCK_RESOURCES ?? '')
          .split(',')
          .map((s) => s.trim())
          .includes(r)
      );

export const isMock = (r: Resource) => mockedResources.includes(r);
export const pollMs = Number(env.VITE_POLL_MS) || 10000;

export class ApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

/** FastAPI validation errors are a list of {loc, msg}; show them as sentences. */
export function describeError(detail: unknown): string {
  if (Array.isArray(detail)) {
    return detail
      .map(
        (d: any) =>
          `${(d?.loc ?? []).filter((x: unknown) => x !== 'body').join(' ') || 'Request'}: ${d?.msg ?? 'invalid value'}`
      )
      .join('; ');
  }

  return typeof detail === 'string'
    ? detail
    : 'The request was not accepted';
}

async function http(
  path: string,
  init?: RequestInit,
  timeout = 8000
): Promise<unknown> {
  let res: Response;

  const url = `${API_BASE_URL}${path}`;

  try {
    res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw new ApiError(`Cannot reach the backend (${url})`);
  }

  if (!res.ok) {
    let detail = res.statusText;

    try {
      detail = (await res.json()).detail ?? detail;
    } catch {
      /* non-JSON error body */
    }

    throw new ApiError(
      `${res.status} ${describeError(detail)} (${path})`,
      res.status
    );
  }

  try {
    return await res.json();
  } catch {
    throw new ApiError(
      `Backend did not return JSON (${path})`,
      res.status
    );
  }
}

// Endpoints a backend may not have.
const OPTIONAL: Partial<Record<Resource, string>> = {};

async function get(
  resource: Resource,
  path: string,
  mock: () => unknown
): Promise<unknown> {
  if (!isMock(resource)) {
    const optional = OPTIONAL[resource];

    if (optional) {
      const doc: any = await api.openapi().catch(() => undefined);

      if (
        doc?.paths &&
        !Object.keys(doc.paths).some(
          (p) =>
            p.replace(/\{[^}]+\}/g, '{}') ===
            optional.replace(/\{[^}]+\}/g, '{}')
        )
      ) {
        throw new ApiError(`This backend has no ${optional} endpoint`, 404);
      }
    }

    return http(path);
  }

  const body = mock();

  if (body === undefined) {
    throw new ApiError(`404 No development fixture (${path})`, 404);
  }

  return structuredClone(body);
}

const enc = encodeURIComponent;

let schema: Promise<unknown> | undefined;

const evidencePath = (alertId: string) =>
  `/api/alerts/${enc(alertId)}/evidence`;

export const api = {
  devices: async () =>
    A.list(await get('devices', '/api/devices', () => fx.devices), 'devices')
      .map(A.toDevice),

  alerts: async () =>
    A.list(
      await get('alerts', '/api/alerts', () => fx.alertsWithEvidence),
      'alerts'
    ).map(A.toAlert),

  events: async () =>
    A.list(await get('events', '/api/events', () => fx.events), 'events')
      .map(A.toEvent),

  incidents: async () =>
    A.list(
      await get('incidents', '/api/incidents', () => fx.incidents),
      'incidents'
    ).map(A.toIncident),

  incident: async (id: string) =>
    A.toIncident(
      (await get(
        'incidents',
        `/api/incidents/${enc(id)}`,
        () => fx.incidents.find((i) => i.id === id)
      )) as any
    ),

  alert: async (id: string) =>
    get('alerts', `/api/alerts/${enc(id)}`, () =>
      fx.alerts.find((a) => a.id === id)
    ),

  anomalyAlerts: async () =>
    A.list(await get('alerts', '/api/anomaly/alerts', () => []), 'alerts')
      .map(A.toAlert),

  rawEvidence: (alertId: string) =>
    get('evidence', evidencePath(alertId), () =>
      fx.evidence[alertId] ?? []
    ),

  evidence: async (alertId: string) =>
    A.list(
      await get('evidence', evidencePath(alertId), () =>
        fx.evidence[alertId] ?? []
      ),
      'evidence'
    )
      .map(A.toEvidence)
      .map((e) => ({ ...e, alert_id: alertId })),

  network: (kind: 'attack-paths' | 'blast-radius', source: string) =>
    http(
      `/api/network/${kind}?source_device_id=${enc(source)}`
    ) as Promise<any>,

  health: () => http('/backend-health'),

  verifyEvidence: (alertId: string) =>
    http(`/api/evidence/${enc(alertId)}/verify`),

  openapi: () => {
    schema ??= http('/openapi.json').catch((e) => {
      schema = undefined;
      throw e;
    });

    return schema;
  },

  /** Actions always go to the real backend, are never mocked and never retried. */
  post: (path: string, body?: unknown) =>
    http(
      path,
      body === undefined
        ? { method: 'POST' }
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
      60000
    ),

  graph: async () =>
    A.toGraph(
      await get('graph', '/api/network/graph', () => fx.graph)
    ),

  analysis: async (id: string) =>
    A.toAnalysis(
      await get(
        'analysis',
        `/api/incidents/${enc(id)}/analysis`,
        () => fx.analysis[id]
      ),
      id
    ),

  responses: async (id: string) =>
    A.list(
      await get(
        'responses',
        `/api/incidents/${enc(id)}/responses`,
        () => fx.responses[id] ?? []
      ),
      'responses'
    ).map(A.toResponse),

  verification: async (responseId: string) =>
    A.toVerification(
      await get(
        'verification',
        `/api/responses/${enc(responseId)}/verification`,
        () => ({
          response_id: responseId,
          status: 'not_verified',
          summary:
            'Development mock: no action was executed, so there is nothing to verify.',
          checks: [],
        })
      ),
      responseId
    ),

  /** Persist an analyst decision. This records approval/rejection; it does not execute containment. */
  decide: async (
    responseId: string,
    decision: 'approve' | 'reject',
    analyst: string
  ): Promise<void> => {
    if (isMock('responses')) {
      const found = Object.values(fx.responses)
        .flat()
        .find((r) => r.id === responseId);

      if (!found) {
        throw new ApiError('404 Unknown response', 404);
      }

      found.status =
        decision === 'approve' ? 'approved' : 'rejected';

      return;
    }

    await http(`/api/responses/${enc(responseId)}/${decision}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analyst }),
    });
  },
};
