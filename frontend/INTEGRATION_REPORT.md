# Frontend–backend integration report (31 Dec 2026)

## 1. Modified files (under frontend/)

| File | Change |
|---|---|
| vite.config.ts | Proxy to 127.0.0.1:8000 for /api, /openapi.json and /backend-health (health = GET /) |
| .env.example | Backend address |
| src/App.tsx | "Lab" tab |
| src/api/client.ts | Detection, lab, POST, health and evidence-verify calls; skips endpoints the backend does not list |
| src/api/adapters.ts | Backend field names: device_id, alert_id, attack_type, rule_name, IPs, numeric criticality, UTC timestamps, sha256_hash |
| src/api/mock/data.ts | Sample evidence now keyed by alert |
| src/types.ts | Fields for the above |
| src/data.tsx | Matches IPs to devices; builds the graph from events; refresh |
| src/components/DevicePanel.tsx | Evidence comes from the device's alerts |
| src/components/NetworkCanvas.tsx | Marker means "has alerts or an active incident" |
| src/components/ui.tsx | Type error fix (would have failed `npm run build`) |
| src/pages/Dashboard.tsx | Backend status, anomaly alerts, event form |
| src/pages/Network.tsx | Device list and registration |
| src/pages/Evidence.tsx | By alert; stored hash, integrity verification, alert details |
| src/pages/Exposure.tsx | Numeric criticality |
| src/pages/Confidence.tsx | Works from alerts; columns are recorded scores when no level is sent |
| src/pages/Incidents.tsx | Seven Response Intelligence operations |
| src/styles.css | Styles for forms and responses, same theme |
| README.md | Old test status removed (this report replaces it) |

No new dependencies. The backend was not modified.

## 2. New files
- src/pages/Lab.tsx: test and detection buttons, web-security form.
- src/components/ApiForm.tsx: forms generated from /openapi.json, and the response viewer.
- INTEGRATION_REPORT.md

## 3. Buttons
None of these existed, so all were added: six Lab tests, Run Network Detection, Run AI Anomaly Detection, Inspect request, Register device, Submit event, Verify integrity, and the seven intelligence operations. Existing Approve/Reject stay for a future responses API.

## 4. API mapping

"Stand-in" = passed in a browser against a simulation of your backend, not the real one.

| Feature | Method and endpoint | Status |
|---|---|---|
| Backend status | GET / | Stand-in |
| Devices | GET, POST /api/devices | Stand-in |
| Events | GET, POST /api/events | Stand-in |
| Six lab tests | POST /api/lab/{port-scan, brute-force, sql-injection, xss, ai-anomaly, normal-traffic} | Stand-in |
| Network detection | POST /api/detection/run | Stand-in |
| AI detection | POST /api/anomaly/run, GET /api/anomaly/alerts | Stand-in |
| Web inspection | POST /api/web-security/inspect | Stand-in |
| Alerts | GET /api/alerts, GET /api/alerts/{id} | Stand-in |
| Alert evidence | from GET /api/alerts (inline) | Stand-in |
| Integrity check | GET /api/evidence/{id}/verify | Stand-in |
| Intelligence | POST /api/intelligence/{assess, assess/{id}, evaluate-response, approve-response, reversibility, counterfactual, verify-containment} | Stand-in, using your engine code |
| Graph, attack paths, blast radius | built from /api/devices and /api/events | Stand-in |
| Incidents, analysis, response list, approve/reject | none in backend | Not available |

Not connected: GET /api/detection/alerts (alerts already show these), GET /api/alerts/{id}/evidence and GET /api/evidence/{id} (same data as inline), POST /api/evidence/{id} (manual evidence; not requested).

## 5. Testing
- **Tested:** type check with your installed packages (clean), 8 unit tests, 36 browser checks with real React Flow (including zoom, pan, drag), mock mode renders.
- **How:** bundled with esbuild and served with a stand-in server that used your Pydantic classes and intelligence engines. Routes, database and detectors were imitated.
- **Not tested:** your real FastAPI app (FastAPI and SQLAlchemy unavailable here), Vite dev server and `vite build` (your node_modules holds Windows binaries).

## 6. Run

Terminal 1:
    cd /d D:\VIGILANT\backend
    uvicorn app.main:app --reload

Only if your database predates SHA-256 (error "no such column: evidence.sha256_hash"), run once from that folder: `python add_column.py`

Terminal 2, in your frontend folder:
    npm run dev

Open the address Vite prints (usually http://localhost:5173). Use `npm run dev`, not `dev:mock`.

## 7. Manual test
Press F12, open Network, filter Fetch/XHR.

1. Dashboard: "Backend ... Running". Request backend-health 200.
2. Network: register LAB-01, name Lab PC, ip 10.0.0.5, type Workstation, purpose test, criticality 90. POST devices 200; it appears in the list. Submit again: 409 "Device already exists".
3. Lab: run **Normal Traffic first**. POST normal-traffic 200, alerts generated 0 (on a quiet database).
4. Lab: Port Scan, Brute Force, SQL Injection, XSS. Each returns 200 with message, alerts, SHA-256, recommendation, NOT_EXECUTED. AI Anomaly also shows detection_result.
5. Lab: both detection buttons. POST run 200 with counts (0 new is normal after the tests).
6. Lab: web inspection with source_ip 10.0.0.5, destination_ip 127.0.0.1, query `q=<script>`. Response lists XSS and an alert id.
7. Dashboard: submit event_type NETWORK_CONNECTION, source_ip 10.0.0.5, destination_ip 10.0.0.9. It appears in recent events and on the graph.
8. Evidence Vault: pick an alert, open details, click Verify integrity. GET verify 200 with VALID.
9. Incidents & response: choose an operation and an alert, send. POST under intelligence, 200.

## 8. Remaining issues (backend)
1. **assess/{alert_id}** turns confidence 0.9 into 0, so it always returns MONITOR. Fix in app/api/response_intelligence.py:
   `"confidence_score": round(max(0, min(1, alert.confidence or 0)) * 100),`
2. Network rules skip an alert already raised for the same source in 5 minutes, so a repeated test can show 0 alerts.
3. Any 10 events from one source in 5 minutes raise "Repeated Connection Attempts", so Normal Traffic can alert after other tests.
4. Each AI run flags about 10% of the last hour's events again, creating duplicates.
5. The SQL rule matches `/*`, so a normal `Accept: */*` header is flagged.
6. No authentication on any endpoint. Keep it off untrusted networks.
7. No incident, graph or analysis endpoints; trust.py and timeline.py are empty.
