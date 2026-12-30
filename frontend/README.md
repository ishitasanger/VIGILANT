# Doomsday Sentinel: frontend (Person 2)

React + TypeScript + Vite + React Flow.

## Run

Needs Node 20 or newer.

```bash
npm install
npm run dev:mock     # development fixtures, no backend needed
npm run dev          # real FastAPI on http://localhost:8000
npm test
npm run build
```

Settings are in `.env.example`; copy it to `.env.local` to change them.

## Switching from mock to real

Run `npm run dev`. If only some endpoints exist, mock the rest explicitly:

```
VITE_MOCK_RESOURCES=analysis,responses,verification
```

A banner lists whatever is mocked. There is no silent fallback: a failing real endpoint shows an error.

## Serving the build

`npm run build` writes `dist/`. It calls `/api` on its own origin, so serve it from FastAPI, **after** the API routes:

```python
from fastapi.staticfiles import StaticFiles
app.mount("/", StaticFiles(directory="frontend/dist", html=True), name="ui")
```

## Layout

- `src/api/client.ts`: all requests. `adapters.ts`: all backend field names. `mock/`: fixtures.
- `src/lib/graph.ts`: reachability, used only if the backend sends none.
- `src/components/`, `src/pages/`: UI.
- `docs/API_CONTRACT.md`: what teammates need to implement.

## Assumptions

1. No existing repository or backend was available, so the contract is proposed.
2. `/api/events` and the two approval POSTs are additions to the brief.
3. Active incident = status `open` or `investigating`.
4. Device status, severity, confidence and recommendations are displayed as sent, never recalculated. Dashboard numbers are counts of returned records.
5. Calculated reachability follows connection direction (toggle for two-way), includes potential edges and ignores containment rules.
6. Data refreshes by polling (10 s). Intended for hackathon scale; very large graphs or evidence sets would need paging.
7. There is no login. Do not expose this to an untrusted network.

## Test status (30 Dec 2026)

Checked: 8 unit tests, and a browser run of every page in mock mode and over HTTP against a stand-in server.

**Not yet checked**, because these packages could not be installed where this was built:

- Real React Flow: a stand-in drew the graph, so zoom, pan, drag, fit and edge routing are untested.
- `npm install`, Vite dev server and `npm run build`.
- Type check against the real React type definitions.
- A real FastAPI backend.
