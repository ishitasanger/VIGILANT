// Shared shapes. `undefined` means the backend did not send the field;
// an empty string means it sent an empty value. The UI keeps these apart.

export interface Device {
  id: string;
  name?: string;
  ip?: string;
  type?: string;
  criticality?: string;
  /** High business criticality, by the backend's own threshold. */
  important?: boolean;
  status?: string;
  sharedIpWith?: string[];
  ipOwner?: boolean;
}

export type EdgeBasis = 'observed' | 'inferred' | 'unstated';

export interface Edge {
  id: string;
  source: string;
  target: string;
  basis: EdgeBasis;
  protocol?: string;
  port?: string;
  count?: number;
  first_seen?: string;
  last_seen?: string;
}

export interface Graph {
  nodes: Device[];
  edges: Edge[];
}

export interface Alert {
  id: string;
  source_ip?: string;
  destination_ip?: string;
  evidence: Evidence[];
  incident_id?: string;
  event_id?: string;
  device_id?: string;
  confidence?: Confidence;
  title?: string;
  severity?: string;
  timestamp?: string;
  rule?: string;
  description?: string;
}

export interface SecurityEvent {
  id: string;
  timestamp?: string;
  event_type?: string;
  source_device_id?: string;
  destination_device_id?: string;
  destination_port?: string;
  description?: string;
}

export interface Confidence {
  score?: number;
  scale?: string;
  level?: string;
  explanation?: string;
  factors?: string[];
  evidence_count?: number;
}

export interface Incident {
  id: string;
  title?: string;
  status?: string;
  severity?: string;
  source_device_id?: string;
  device_ids: string[];
  confidence?: Confidence;
  evidence_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Evidence {
  id: string;
  alert_id?: string;
  sha256?: string;
  evidence_id?: string;
  incident_id?: string;
  event_id?: string;
  source_device_id?: string;
  destination_device_id?: string;
  destination_address?: string;
  timestamp?: string;
  event_type?: string;
  detection_rule?: string;
  severity?: string;
  connection?: Record<string, unknown>;
  http?: Record<string, unknown>;
  description?: string;
}

export interface AttackPath {
  id: string;
  device_ids: string[];
  basis?: string;
  note?: string;
}

export interface BlastRadius {
  source_device_id?: string;
  reachable_device_ids: string[];
  note?: string;
}

export interface Analysis {
  incident_id: string;
  confidence?: Confidence;
  severity?: string;
  risk?: { priority?: string; score?: number; scale?: string; business_impact?: string; rationale?: string };
  owasp?: { id?: string; name?: string; detail?: string }[];
  attack_paths?: AttackPath[];
  blast_radius?: BlastRadius;
}

export interface ResponseOption {
  id: string;
  incident_id?: string;
  title?: string;
  description?: string;
  actions: string[];
  disruption?: string;
  affected_services?: string[];
  reversibility?: string;
  expected_effect?: string;
  counterfactual?: string;
  recommended: boolean;
  score?: number;
  security_effectiveness?: number;
  business_disruption?: number;
  reversibility_score?: number;
  analyst?: string;
  decided_at?: string;
  rationale?: string;
  status?: string;
}

export interface Verification {
  response_id: string;
  status?: string;
  summary?: string;
  verified_at?: string;
  checks: { name?: string; result?: string; detail?: string }[];
}
