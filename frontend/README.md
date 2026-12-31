# VIGILANT frontend

React 19 + TypeScript + Vite + React Flow analyst interface.

## Run

```powershell
npm install
npm run dev
```

The frontend proxies `/api` and `/openapi.json` to FastAPI at `http://127.0.0.1:8000` by default. Start the backend in a separate terminal first. Set `BACKEND_URL` in `.env.local` if needed.

## Checks

```powershell
npm test
npm run build
```

## Structure

- `src/api/client.ts`: HTTP requests and API resource access.
- `src/api/adapters.ts`: backend response normalization.
- `src/data.tsx`: shared device, event, alert, incident and graph data.
- `src/components/`: reusable interface components and React Flow canvas.
- `src/pages/`: dashboard, network, exposure, incidents, evidence, confidence and lab screens.

The frontend uses real backend endpoints by default. Mock mode is only for development and is explicitly labelled in the UI.

## Behaviour and limitations

- Incident records are derived one-to-one from alerts; multi-alert incident correlation is deferred.
- Attack-path and blast-radius calculations are estimates from recorded network relationships.
- Analyst approve/reject decisions are saved by the backend but do not execute containment.
- Generic API forms remain available for controlled engine testing; they are not intended to replace the main analyst workflow.
