# Running and testing VIGILANT (Windows PowerShell)

Adjust `D:\VIGILANT` to where you extracted the project.

## First-time setup
    cd D:\VIGILANT
    python -m venv venv          # skip if venv already exists
    .\venv\Scripts\Activate.ps1
    pip install -r requirements.txt
    cd frontend
    npm install

## Terminal 1: backend
    cd D:\VIGILANT
    .\venv\Scripts\Activate.ps1
    cd backend
    uvicorn app.main:app --reload

## Terminal 2: frontend
    cd D:\VIGILANT\frontend
    npm run dev

Open the address Vite prints (normally http://localhost:5173).

## Automated tests
    cd D:\VIGILANT
    .\venv\Scripts\Activate.ps1
    $env:PYTHONPATH = ".;backend"
    python -m pytest -q tests
    cd frontend
    npm test
    npm run build

## Manual checks (lab tests add rows to your database; copy it first if you want it unchanged)
| Page | Do this | Expect |
|---|---|---|
| Network map | Open | Shared-IP warning for 192.168.1.10; Employee Computer linked to Main Server |
| Attack paths | Source: Employee Computer | Path to Main Server, marked potential |
| Blast radius | Source: Employee Computer, then Main Server | Main Server reachable; then zero reachable |
| Security lab | Run SQL Injection Test | New alert, evidence text, response assessment |
| Evidence vault | Verify all | Record #1 has no stored hash, so integrity shows Warning |
| Incidents | Pick an alert | One recommended card plus the alternatives returned |
| Incidents | Approve one, reject another, reload | Both decisions remain; nothing is executed |
| Confidence | Select incidents | Severity and confidence shown separately |
| Dashboard | Submit an event | Readable "saved" panel |

A low-confidence alert (below 40) returns only Monitor. That is the engine's rule.

## Deferred (not implemented)
Trust Decay, Time Stone / Timeline, Cascade Simulator, Response Regret, Visibility Index, Adaptive Containment Ladder.
