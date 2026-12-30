# API contract (PROPOSED)

No backend code existed when the frontend was written, so this is a proposal for Person 1 and Person 3 to confirm.
If a name differs, only `src/api/adapters.ts` needs to change.

**Rules**

- JSON over HTTP under `/api`. Lists may be a bare array or `{"items": [...]}`.
- Device and incident IDs are identical everywhere.
- Timestamps are ISO 8601 with timezone (`2026-12-29T16:31:00Z`).
- Omit a field (or send `null`) when unknown. Send `""` only for a value that really is empty.
- Errors: HTTP status plus `{"detail": "..."}` (FastAPI default).

## Person 1: detection and evidence

| Endpoint | Returns |
|---|---|
| `GET /api/devices` | `[{id, name, ip, type, criticality, status}]` |
| `GET /api/alerts` | `[{id, incident_id, event_id, device_id, title, severity, timestamp, detection_rule, description}]` |
| `GET /api/events` (extra; optional) | `[{id, timestamp, event_type, source_device_id, destination_device_id, description}]` |
| `GET /api/incidents` | `[Incident]` |
| `GET /api/incidents/{incident_id}` | `Incident` |
| `GET /api/evidence/{incident_id}` | `[{id, incident_id, event_id, source_device_id, destination_device_id, destination_address, timestamp, event_type, detection_rule, severity, connection:{}, http:{}, description}]` |
| `GET /api/network/graph` | `{nodes:[Device], edges:[{id, source, target, basis, protocol, port, count, first_seen, last_seen}]}` |

`Incident` = `{id, title, status, severity, source_device_id, device_ids:[], evidence_count, confidence, created_at, updated_at}`

Values the UI recognises:

- `type`: `workstation`, `server`, `database`
- device `status`: `normal`, `suspicious`, `contained`
- `severity`, `criticality`: `low`, `medium`, `high`, `critical`
- incident `status`: `open`, `investigating` (both count as active), `contained`, `resolved`
- edge `basis`: `observed` or `inferred` (or boolean `observed`). **If omitted, the UI shows the edge as "basis not stated", not as observed.**
- Edge direction is initiator → destination.

Do not send secrets (passwords, tokens, cookies) in `http` or `connection`; the UI displays them as received.

## Person 3: analysis and response

`GET /api/incidents/{incident_id}/analysis`

```json
{
  "incident_id": "INC-001",
  "severity": "critical",
  "confidence": {"score": 0.82, "scale": "0-1 heuristic, not a probability", "level": "high",
                 "explanation": "...", "factors": ["..."], "evidence_count": 2},
  "risk": {"priority": "P1", "score": 87, "scale": "0-100", "business_impact": "...", "rationale": "..."},
  "owasp": [{"id": "A03:2021", "name": "Injection", "detail": "..."}],
  "attack_paths": [{"id": "p1", "device_ids": ["DEV-001", "DEV-003", "DEV-004"], "note": "..."}],
  "blast_radius": {"source_device_id": "DEV-001", "reachable_device_ids": ["DEV-003", "DEV-004"], "note": "..."}
}
```

Every block is optional. Without `attack_paths` / `blast_radius` the UI calculates reachability and says so.
**The confidence matrix places an incident only when `confidence.level` is `low`, `medium` or `high`.** A score alone is shown but not bucketed.

`GET /api/incidents/{incident_id}/responses`

`[{id, incident_id, title, description, actions:[], disruption, affected_services:[], reversibility, expected_effect, counterfactual, recommended, rationale, status}]`

`status`: `proposed` or `pending_approval` (shows Approve/Reject), `rejected`, `approved`, `executed`, `completed`, `verified`, `failed`.

`GET /api/responses/{response_id}/verification`

`{response_id, status, summary, verified_at, checks:[{name, result, detail}]}`

## Approval (proposed; confirm with Person 3)

- `POST /api/responses/{response_id}/approve` body `{"analyst": "name"}`
- `POST /api/responses/{response_id}/reject` body `{"analyst": "name"}`

Return 2xx with JSON. The backend must enforce who may approve and reject a second decision (409).
The analyst name typed in the UI is **not authentication**.
