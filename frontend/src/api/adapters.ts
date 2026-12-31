// The ONLY place that knows backend field names. If Person 1 or Person 3 name a
// field differently, change it here and nowhere else.
import type {
  Alert, Analysis, Confidence, Device, Edge, Evidence, Graph, Incident,
  ResponseOption, SecurityEvent, Verification,
} from '../types';

type Raw = Record<string, any>;

const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const str = (v: unknown): string | undefined => (v === undefined || v === null ? undefined : String(v));
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const strList = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.map(String) : undefined);
const record = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : undefined;
const lower = (v: unknown) => str(v)?.trim().toLowerCase();
const pick = (r: Raw, ...keys: string[]) => keys.map((k) => r[k]).find((v) => v !== undefined && v !== null);

/** Accepts a bare array or an envelope such as {items:[...]} / {devices:[...]}. */
export function list(body: unknown, key: string): Raw[] {
  if (Array.isArray(body)) return body.map(obj);
  const o = obj(body);
  const inner = o[key] ?? o.items ?? o.data;
  if (Array.isArray(inner)) return inner.map(obj);
  throw new Error(`Unexpected response shape: expected a list of ${key}`);
}

function requireId(r: Raw, ...keys: string[]): string {
  const id = str(pick(r, ...keys));
  if (!id) throw new Error(`Record is missing an identifier (${keys.join(' / ')})`);
  return id;
}

/** The backend stores UTC but SQLite drops the zone; without it browsers assume local time. */
export const utc = (v: unknown) => {
  const t = str(v);
  return t && /^\d{4}-\d\d-\d\dT[\d:.]+$/.test(t) ? `${t}Z` : t;
};

function deviceType(v: unknown) {
  const t = lower(v);
  if (!t) return t;
  if (/database|\bdb\b/.test(t)) return 'database';
  if (t.includes('server')) return 'server';
  if (/workstation|laptop|desktop|\bpc\b/.test(t)) return 'workstation';
  return t;
}

export const toDevice = (r: Raw): Device => ({
  // device_id is the identifier other records use; `id` is only the database row.
  id: requireId(r, 'device_id', 'id'),
  name: str(pick(r, 'name', 'device_name', 'hostname')),
  ip: str(pick(r, 'ip', 'ip_address')),
  type: deviceType(pick(r, 'type', 'device_type')),
  // Numeric criticality is 0-100. The backend calls round(c / 20) >= 4 (c >= 70) "high".
  criticality: lower(r.status) === 'unregistered' ? undefined : typeof r.criticality === 'number' ? `${r.criticality}/100` : lower(pick(r, 'criticality', 'business_criticality')),
  important: typeof r.criticality === 'number' ? r.criticality >= 70 : ['high', 'critical'].includes(lower(r.criticality) ?? ''),
  status: lower(r.status) === 'active' ? 'normal' : lower(r.status),
  sharedIpWith: strList(r.shared_ip_with),
  ipOwner: typeof r.ip_owner === 'boolean' ? r.ip_owner : undefined,
});

export function toEdge(r: Raw, i: number): Edge {
  const source = requireId(r, 'source', 'source_device_id', 'source_ip');
  const target = requireId(r, 'target', 'destination_device_id', 'destination_ip');
  const stated = lower(r.basis) ?? (r.observed === true ? 'observed' : r.observed === false ? 'inferred' : undefined);
  return {
    id: str(r.id) ?? `${source}->${target}#${i}`,
    source,
    target,
    // Never assume an edge was observed unless the backend says so.
    basis: stated === 'observed' || stated === 'inferred' ? stated : 'unstated',
    protocol: str(r.protocol),
    port: str(pick(r, 'port', 'destination_port')),
    count: num(pick(r, 'count', 'connection_count')),
    first_seen: str(r.first_seen),
    last_seen: str(r.last_seen),
  };
}

export function toGraph(body: unknown): Graph {
  const o = obj(body);
  if (!Array.isArray(o.nodes) || !Array.isArray(o.edges)) {
    throw new Error('Unexpected response shape: expected {nodes, edges}');
  }
  return { nodes: o.nodes.map((n: unknown) => toDevice(obj(n))), edges: o.edges.map((e: unknown, i: number) => toEdge(obj(e), i)) };
}

export function toAlert(r: Raw): Alert {
  const id = requireId(r, 'alert_id', 'id');
  const sourceIp = str(r.source_ip);
  const known = str(pick(r, 'device_id', 'source_device_id'));
  const confidence = toConfidence(r.confidence, r);
  if (confidence?.score !== undefined && !confidence.scale && str(r.rule_name)) {
    confidence.scale = '0-1, set by the detection rule; not a calibrated probability';
  }
  const alert: Alert = {
    id,
    incident_id: str(r.incident_id),
    event_id: str(r.event_id),
    // The backend writes "UNKNOWN" for unregistered sources; show the address instead.
    device_id: known && known !== 'UNKNOWN' ? known : sourceIp ?? known,
    source_ip: sourceIp,
    destination_ip: str(r.destination_ip),
    confidence,
    title: str(pick(r, 'attack_type', 'title', 'alert_type', 'name')),
    severity: lower(r.severity),
    timestamp: utc(pick(r, 'timestamp', 'created_at')),
    rule: str(pick(r, 'rule_name', 'detection_rule', 'rule')),
    description: str(r.description),
    evidence: [],
  };
  // /api/alerts includes evidence; connection fields come from the parent alert.
  alert.evidence = (Array.isArray(r.evidence) ? r.evidence : []).map((e: Raw, i: number) => ({
    ...toEvidence({ evidence_id: `${id}-${i + 1}`, ...e }),
    alert_id: id,
    source_device_id: alert.device_id,
    destination_address: alert.destination_ip,
    detection_rule: alert.rule,
    severity: alert.severity,
  }));
  return alert;
}

export const toEvent = (r: Raw): SecurityEvent => ({
  id: requireId(r, 'id', 'event_id'),
  timestamp: utc(r.timestamp),
  event_type: str(pick(r, 'event_type', 'type')),
  source_device_id: str(pick(r, 'source_device_id', 'device_id', 'source_ip')),
  destination_device_id: str(pick(r, 'destination_device_id', 'destination_ip')),
  destination_port: str(r.destination_port),
  description: str(r.description),
});

export function toConfidence(v: unknown, sibling: Raw = {}): Confidence | undefined {
  // Accepts confidence: 0.82 | "high" | {score, scale, level, ...}
  const c: Raw = typeof v === 'number' ? { score: v } : typeof v === 'string' ? { level: v } : obj(v);
  const out: Confidence = {
    score: num(pick(c, 'score', 'value') ?? sibling.confidence_score),
    scale: str(c.scale ?? sibling.confidence_scale),
    level: lower(c.level ?? sibling.confidence_level),
    explanation: str(c.explanation),
    factors: strList(c.factors),
    evidence_count: num(c.evidence_count),
  };
  return Object.values(out).some((x) => x !== undefined) ? out : undefined;
}

const known = (id?: string) => (id === 'UNKNOWN' ? undefined : id);

export const toIncident = (r: Raw): Incident => ({
  id: requireId(r, 'id', 'incident_id'),
  title: str(pick(r, 'title', 'name')),
  status: lower(r.status),
  severity: lower(r.severity),
  source_device_id: known(str(pick(r, 'source_device_id', 'device_id'))),
  device_ids: (strList(r.device_ids) ?? []).filter((d) => d !== 'UNKNOWN'),
  confidence: toConfidence(r.confidence, r),
  evidence_count: num(r.evidence_count),
  created_at: utc(r.created_at),
  updated_at: utc(r.updated_at),
});

export const toEvidence = (r: Raw): Evidence => ({
  id: requireId(r, 'evidence_id', 'id'),
  alert_id: str(r.alert_id),
  incident_id: str(r.incident_id),
  event_id: str(r.event_id),
  source_device_id: str(pick(r, 'source_device_id', 'device_id', 'source_ip')),
  destination_device_id: str(r.destination_device_id),
  sha256: str(pick(r, 'sha256', 'sha256_hash', 'evidence_hash', 'hash')),
  destination_address: str(pick(r, 'destination_address', 'destination_ip')),
  timestamp: utc(r.timestamp),
  event_type: str(pick(r, 'event_type', 'evidence_type')),
  detection_rule: str(pick(r, 'detection_rule', 'rule')),
  severity: lower(r.severity),
  connection: record(pick(r, 'connection', 'connection_details')),
  http: record(pick(r, 'http', 'http_request')),
  description: str(r.description),
});

export function toAnalysis(body: unknown, incidentId: string): Analysis {
  const r = obj(body);
  const blast = record(r.blast_radius);
  return {
    incident_id: str(r.incident_id) ?? incidentId,
    confidence: toConfidence(r.confidence, r),
    severity: lower(r.severity),
    risk: record(r.risk),
    owasp: Array.isArray(r.owasp) ? r.owasp.map(obj) : undefined,
    attack_paths: Array.isArray(r.attack_paths)
      ? r.attack_paths.map((p: Raw, i: number) => ({
          id: str(p.id) ?? `path-${i + 1}`,
          device_ids: strList(p.device_ids) ?? [],
          basis: lower(p.basis),
          note: str(p.note),
        }))
      : undefined,
    blast_radius:
      blast && Array.isArray(blast.reachable_device_ids)
        ? {
            source_device_id: str(blast.source_device_id),
            reachable_device_ids: blast.reachable_device_ids.map(String),
            note: str(blast.note),
          }
        : undefined,
  };
}

export const toResponse = (r: Raw): ResponseOption => ({
  id: requireId(r, 'id', 'response_id'),
  incident_id: str(r.incident_id),
  title: str(pick(r, 'title', 'name', 'strategy'))?.replace(/\bIp\b/g, 'IP'),
  description: str(r.description),
  actions: strList(r.actions) ?? [],
  disruption: str(r.disruption),
  affected_services: strList(r.affected_services),
  reversibility: str(r.reversibility),
  expected_effect: str(r.expected_effect),
  counterfactual: str(r.counterfactual),
  recommended: r.recommended === true,
  rationale: str(r.rationale),
  status: lower(r.status),
  score: num(r.score),
  security_effectiveness: num(r.security_effectiveness),
  business_disruption: num(r.business_disruption),
  reversibility_score: num(r.reversibility_score),
  analyst: str(r.analyst),
  decided_at: utc(r.decided_at),
});

export function toVerification(body: unknown, responseId: string): Verification {
  const r = obj(body);
  return {
    response_id: str(r.response_id) ?? responseId,
    status: lower(r.status),
    summary: str(r.summary),
    verified_at: str(r.verified_at),
    checks: Array.isArray(r.checks) ? r.checks.map(obj) : [],
  };
}
