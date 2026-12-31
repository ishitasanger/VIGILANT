// Controlled test scenarios and on-demand detection. Not live network monitoring.
import { useRef, useState } from 'react';
import { api } from '../api/client';
import { ApiForm, Result } from '../components/ApiForm';
import { Badge, Card } from '../components/ui';
import { useData } from '../data';
import { go } from '../lib/hooks';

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

function LabSummary({ data }: { data: any }) {
  const alerts: any[] = data.alerts ?? [];
  return (
    <div className="result">
      <p><b>{data.message}</b> · alerts generated: <b>{data.alerts_generated}</b></p>
      {alerts.length === 0 && <p className="state">No new alert. Network rules do not repeat an alert for the same source within 5 minutes.</p>}
      {alerts.map((a) => (
        <div key={a.alert_id} className="inspector">
          <p>
            <button className="link" onClick={() => go('evidence', { alert: a.alert_id })}>{a.alert_id}</button> {a.attack_type}{' '}
            <Badge kind="sev" value={String(a.severity).toLowerCase()} /> confidence <b>{a.confidence}</b> (0–1) · {a.rule_name}
          </p>
          <ul>
            {a.evidence?.map((e: any) => (
              <li key={e.evidence_id}>{e.description}<br /><small>SHA-256 {e.sha256_hash ?? 'not stored'} (not verified here)</small></li>
            ))}
          </ul>
        </div>
      ))}
      {data.response_intelligence.length > 0 && (
        <table>
          <thead><tr><th>Alert</th><th>Recommended</th><th>Approval</th><th>Reversibility</th><th>Execution</th></tr></thead>
          <tbody>
            {data.response_intelligence.map((r: any) => (
              <tr key={r.alert_id}>
                <td>{r.alert_id}</td>
                <td>{r.recommendation?.recommended_response ?? r.error ?? '—'}</td>
                <td>{r.approval?.decision ?? '—'}</td>
                <td>{r.reversibility?.reversibility_level ?? '—'}</td>
                <td><b>{r.execution_status}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <details><summary>Full backend response</summary><Result data={data} /></details>
    </div>
  );
}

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
          <button key={path} disabled={!!running} onClick={() => run(label, path)} title={`POST ${path}`}>
            {running === path ? 'Running…' : label}
          </button>
        ))}
      </div>
      {outcome && <h3>{outcome.label}</h3>}
      {outcome?.error && <p className="state error">{outcome.error}</p>}
      {outcome && !outcome.error && (outcome.data?.response_intelligence
        ? <LabSummary data={outcome.data} />
        : <Result data={outcome.data} />)}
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
