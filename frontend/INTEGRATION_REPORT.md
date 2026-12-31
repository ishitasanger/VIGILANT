# VIGILANT integration report — updated bundled build

## Current architecture

- Frontend: React 19, TypeScript, Vite and React Flow.
- Backend: FastAPI, SQLAlchemy and SQLite.
- Vite proxies `/api`, `/openapi.json` and `/backend-health` to FastAPI.
- The frontend API client defaults to real backend data. Mock data is opt-in and visibly labelled.

## Integration work in this build

- Added `GET /api/network/graph` using registered devices and stored event records.
- Added BFS-based `GET /api/network/attack-paths` and `GET /api/network/blast-radius` endpoints.
- Added incident list/detail/analysis endpoints. Incidents are explicitly derived one-to-one from alerts; alert correlation is not implemented.
- Added response-option retrieval using the existing multiverse response engine.
- Added persistence for analyst approve/reject decisions in `response_decisions`.
- Added response verification reporting. The result explicitly says `NOT EXECUTED`; approval does not execute containment.
- Connected existing reversibility and counterfactual engines to response option output.
- Added derived `incident_id` to alert API records.
- Preserved actual evidence database IDs in alert evidence responses.
- Avoided arbitrary IP-to-device assignment when duplicate IP addresses exist.
- Classified event-derived graph relationships as inferred unless event details explicitly confirm success.
- Normalized backend `Active` device status to the frontend's `normal` display status.
- Updated the frontend shell, navigation, dashboard cards and responsive styling.

## Deferred features

Trust Decay, Time Stone/timeline, Cascade Simulator, Response Regret, Visibility Index, Adaptive Containment Ladder and other features not implemented in the existing project remain deferred. No UI or API should imply they are complete.

## Verification performed in the build environment

- Backend source compilation: passed.
- Existing backend tests plus new API integration tests: 37 passed.
- TestClient checks: graph, attack paths, blast radius, incident list/detail/analysis, response retrieval, saved approval and verification.
- TypeScript/TSX syntax transpilation: 20 files, no syntax diagnostics.
- Full Vite build and frontend test runner: not executed because frontend dependencies could not be installed in this environment (npm registry access timed out / required package was not cached). Run `npm install`, `npm test` and `npm run build` on the Windows development machine.

## Known limitations

- No authentication or role-based approval authorization is implemented. Analyst name is an audit field only.
- Response approval/rejection is persisted, but no network containment is executed.
- One alert maps to one derived incident. Multi-alert correlation and lifecycle status management are not implemented.
- Network graph edges are inferred from event records unless event details explicitly identify success.
- Attack-path and blast-radius outputs estimate reachability, not attacker intent, confirmed compromise or damage.
- Confidence is derived from the existing detector score; evidence count is reported but does not recalibrate it.
- Business impact uses the Device criticality field as a proxy because the current Device model does not hold all business-impact dimensions.
- OWASP pattern detection covers selected patterns, not the complete OWASP Top 10.
