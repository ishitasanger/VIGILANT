// Controlled test scenarios and on-demand detection. Not live network monitoring.
import { useRef, useState } from 'react';
import { api } from '../api/client';
import { ApiForm } from '../components/ApiForm';
import { ResultView } from '../components/results';
import { Card } from '../components/ui';
import { useData } from '../data';

const TESTS: [string, string][] = [
  ['Run Port Scan Test', '/api/lab/port-scan'],
  ['Run Brute Force Test', '/api/lab/brute-force'],
  ['Run SQL Injection Test', '/api/lab/sql-injection'],
  ['Run XSS Test', '/api/lab/xss'],
  ['Run AI Anomaly Test', '/api/lab/ai-anomaly'],
  ['Run Normal Traffic Test', '/api/lab/normal-traffic'],
];
const DETECTORS: [string, string][] = [
  ['Run Network Detection', '/api/detection/run'],
  ['Run AI Anomaly Detection', '/api/anomaly/run'],
];

function Runner({ actions }: { actions: [string, string][] }) {
  const { refresh } = useData();
  const lock = useRef(false);
  const [running, setRunning] = useState('');
  const [outcome, setOutcome] = useState<{ label: string; data?: any; error?: string }>();

  const run = async (label: string, path: string) => {
    if (lock.current) return;
    lock.current = true;
    setRunning(path);
    setOutcome(undefined);
    try {
      setOutcome({ label, data: await api.post(path) });
      refresh();
    } catch (e) {
      setOutcome({ label, error: (e as Error).message });
    }
    lock.current = false;
    setRunning('');
  };

  return (
    <>
      <div className="actions">
        {actions.map(([label, path]) => (
          <button key={path} disabled={!!running} onClick={() => run(label, path)}>
            {running === path ? 'Running…' : label}
          </button>
        ))}
      </div>
      {outcome && <h3>{outcome.label}</h3>}
      {outcome?.error && <p className="state error">{outcome.error}</p>}
      {outcome && !outcome.error && <ResultView data={outcome.data} />}
    </>
  );
}

export default function Lab() {
  const { refresh } = useData();
  return (
    <>
      <div className="notice">Controlled test scenarios sent to the real backend. They are not continuous network monitoring.</div>
      <Card title="Lab / Security testing">
        <p className="origin">Register a device first: the tests use a registered device’s IP, and response intelligence needs one.</p><Runner actions={TESTS} /></Card>
      <Card title="Detection on stored events"><Runner actions={DETECTORS} /></Card>
      <Card title="OWASP web security inspection">
        <ApiForm path="/api/web-security/inspect" label="Inspect request" onDone={refresh} />
      </Card>
    </>
  );
}
