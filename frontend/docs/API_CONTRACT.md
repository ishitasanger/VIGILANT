# Implemented API contract

This document describes the endpoints currently implemented by the bundled FastAPI backend. Frontend response normalization is centralized in `src/api/adapters.ts`.

## Core data

| Endpoint | Purpose |
|---|---|
| `GET /api/devices` | Registered device inventory |
| `POST /api/devices` | Register a device |
| `GET /api/events` | Stored network events |
| `POST /api/events` | Store an event |
| `GET /api/alerts` | Alerts with evidence metadata and derived incident IDs |
| `GET /api/alerts/{alert_id}` | Alert details |
| `GET /api/alerts/{alert_id}/evidence` | Evidence for an alert |
| `GET /api/evidence/{alert_id}/verify` | SHA-256 integrity verification for an alert's evidence |

## Network intelligence

| Endpoint | Purpose |
|---|---|
| `GET /api/network/graph` | Device nodes and event-derived communication edges |
| `GET /api/network/attack-paths?source_device_id=...&max_depth=5` | BFS reachability and shortest paths to critical assets |
| `GET /api/network/blast-radius?source_device_id=...` | Reachable devices and critical reachable assets |

Edge basis is `observed` only when an event explicitly contains success metadata. Other event-derived edges are `inferred`. Duplicate IP addresses are not mapped arbitrarily to a registered device.

## Incidents and response workflow

Incident records are currently derived one-to-one from stored alerts. The ID format is `INC-{alert_id}`. Alert grouping and multi-alert correlation are not implemented.

| Endpoint | Purpose |
|---|---|
| `GET /api/incidents` | List derived incident records |
| `GET /api/incidents/{incident_id}` | One derived incident |
| `GET /api/incidents/{incident_id}/analysis` | Confidence, risk, selected OWASP label, attack paths and blast-radius estimate |
| `GET /api/incidents/{incident_id}/responses` | Evaluated response options and any saved analyst decision |
| `POST /api/responses/{response_id}/approve` | Persist analyst approval decision |
| `POST /api/responses/{response_id}/reject` | Persist analyst rejection decision |
| `GET /api/responses/{response_id}/verification` | Report saved decision and whether execution occurred |

Approval/rejection request body:

```json
{"analyst": "Analyst name"}
```

The analyst name is an audit field only, not authentication. Approval does **not** execute containment. Verification explicitly reports `NOT EXECUTED` because no firewall, endpoint or access-control integration is configured.

## Existing engine endpoints

The `/api/intelligence/*`, `/api/detection/*`, `/api/anomaly/*`, `/api/web-security/*`, `/api/lab/*` and `/api/evidence/*` routes remain available. See FastAPI Swagger at `/docs` for request schemas.

## Deferred scope

Trust Decay, Time Stone/timeline, Cascade Simulator, Response Regret, Visibility Index, Adaptive Containment Ladder and other unimplemented features are deferred. They are not represented as completed APIs.
