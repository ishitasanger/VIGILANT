// DEVELOPMENT FIXTURES ONLY. Invented data in the agreed wire format, so the UI
// can be built before teammates' endpoints exist. Never a real observation.

export const devices = [
  { id: 'DEV-001', name: 'Workstation-A', ip: '10.0.1.11', type: 'workstation', criticality: 'low', status: 'suspicious' },
  { id: 'DEV-002', name: 'Workstation-B', ip: '10.0.1.12', type: 'workstation', criticality: 'low', status: 'normal' },
  { id: 'DEV-003', name: 'Internal-App-Server', ip: '10.0.2.10', type: 'server', criticality: 'high', status: 'normal' },
  { id: 'DEV-004', name: 'Customer-DB', ip: '10.0.3.20', type: 'database', criticality: 'critical', status: 'normal' },
  { id: 'DEV-005', name: 'File-Server', ip: '10.0.2.11', type: 'server', criticality: 'medium', status: 'contained' },
];

export const edges = [
  { id: 'E1', source: 'DEV-001', target: 'DEV-003', basis: 'observed', protocol: 'TCP', port: 443, count: 42, last_seen: '2026-12-29T16:40:00Z' },
  { id: 'E2', source: 'DEV-003', target: 'DEV-004', basis: 'observed', protocol: 'TCP', port: 5432, count: 310, last_seen: '2026-12-29T16:41:00Z' },
  { id: 'E3', source: 'DEV-002', target: 'DEV-003', basis: 'observed', protocol: 'TCP', port: 443, count: 18 },
  { id: 'E4', source: 'DEV-001', target: 'DEV-005', basis: 'inferred', protocol: 'TCP', port: 445 },
];

export const graph = { nodes: devices, edges };

export const incidents = [
  {
    id: 'INC-001', title: 'Unusual request pattern from Workstation-A', status: 'open', severity: 'critical',
    source_device_id: 'DEV-001', device_ids: ['DEV-001', 'DEV-003'], evidence_count: 2,
    confidence: { score: 0.82, scale: '0-1 heuristic score, not a probability', level: 'high',
      explanation: 'Two independent detection rules matched.', factors: ['Injection pattern in HTTP request', 'Request rate above baseline'] },
    created_at: '2026-12-29T16:30:00Z',
  },
  {
    id: 'INC-002', title: 'File share access spike', status: 'contained', severity: 'medium',
    source_device_id: 'DEV-005', device_ids: ['DEV-005'], evidence_count: 1,
    confidence: { level: 'low', explanation: 'Single volume-based signal.' },
    created_at: '2026-12-29T11:05:00Z',
  },
];

export const alerts = [
  { id: 'AL-001', incident_id: 'INC-001', event_id: 'EV-101', device_id: 'DEV-001', title: 'Possible SQL injection attempt', severity: 'critical', timestamp: '2026-12-29T16:31:00Z', detection_rule: 'WEB-SQLI-01' },
  { id: 'AL-002', incident_id: 'INC-001', event_id: 'EV-102', device_id: 'DEV-001', title: 'Request rate anomaly', severity: 'high', timestamp: '2026-12-29T16:33:00Z', detection_rule: 'NET-RATE-02' },
  { id: 'AL-003', incident_id: 'INC-002', event_id: 'EV-090', device_id: 'DEV-005', title: 'SMB access volume spike', severity: 'medium', timestamp: '2026-12-29T11:04:00Z', detection_rule: 'NET-SMB-01' },
];

export const events = alerts.map((a) => ({
  id: a.event_id, timestamp: a.timestamp, event_type: a.detection_rule.startsWith('WEB') ? 'http_request' : 'network_connection',
  source_device_id: a.device_id, description: a.title,
}));

export const evidence: Record<string, object[]> = {
  'AL-001': [
    { id: 'EVD-001', incident_id: 'INC-001', event_id: 'EV-101', source_device_id: 'DEV-001', destination_device_id: 'DEV-003',
      timestamp: '2026-12-29T16:31:00Z', event_type: 'http_request', detection_rule: 'WEB-SQLI-01', severity: 'critical',
      connection: { protocol: 'TCP', destination_port: 443 }, http: { method: 'GET', path: "/search?q=' OR '1'='1", status: 500, user_agent: '' },
      description: 'Request parameter matched an injection pattern.' },
  ],
  'AL-002': [
    { id: 'EVD-002', incident_id: 'INC-001', event_id: 'EV-102', source_device_id: 'DEV-001',
      timestamp: '2026-12-29T16:33:00Z', event_type: 'network_connection', detection_rule: 'NET-RATE-02',
      description: 'Connection rate exceeded the configured baseline.' },
  ],
  'AL-003': [
    { id: 'EVD-003', incident_id: 'INC-002', event_id: 'EV-090', source_device_id: 'DEV-005', timestamp: '2026-12-29T11:04:00Z',
      event_type: 'network_connection', detection_rule: 'NET-SMB-01', severity: 'medium', description: 'Unusual volume of SMB sessions.' },
  ],
};

export const analysis: Record<string, object> = {
  'INC-001': {
    incident_id: 'INC-001',
    confidence: incidents[0].confidence,
    risk: { priority: 'P1', business_impact: 'Customer data is reachable through the application server.', rationale: 'Critical database two hops from the source.' },
    owasp: [{ id: 'A03:2021', name: 'Injection', detail: 'Pattern match only; exploitation not confirmed.' }],
  },
};

export const alertsWithEvidence = alerts.map((a) => ({ ...a, evidence: evidence[a.id] ?? [] }));

export const responses: Record<string, any[]> = {
  'INC-001': [
    { id: 'RSP-001', incident_id: 'INC-001', title: 'Block Workstation-A to app server on 443', recommended: true, status: 'pending_approval',
      actions: ['Deny DEV-001 → DEV-003 TCP/443'], disruption: 'Low: one user loses the internal app', affected_services: ['Internal app for Workstation-A'],
      reversibility: 'Full: remove the rule', expected_effect: 'Removes the observed route to Customer-DB from this source',
      rationale: 'Smallest change that cuts the observed route.', counterfactual: 'Without action the observed route stays open.' },
    { id: 'RSP-002', incident_id: 'INC-001', title: 'Isolate the application server', recommended: false, status: 'proposed',
      actions: ['Remove DEV-003 from the network'], disruption: 'High: all users lose the internal app', affected_services: ['Internal app (all users)'],
      reversibility: 'Full, with service restart', expected_effect: 'Cuts every observed route to Customer-DB' },
  ],
};
