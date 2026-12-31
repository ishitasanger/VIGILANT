// The Response Intelligence operations, with form controls prefilled from the selected alert.
import { useState } from 'react';
import { api } from '../api/client';
import { useData } from '../data';
import { label, words } from './kit';
import { ResultView } from './results';
import { Card } from './ui';

const RESPONSES = ['MONITOR', 'BLOCK_IP', 'RESTRICT_ACCESS', 'ISOLATE_DEVICE'];
const EXPECTED: Record<string, string> = { BLOCK_IP: 'BLOCKED', RESTRICT_ACCESS: 'RESTRICTED', ISOLATE_DEVICE: 'ISOLATED' };
const TOOLS = [
  ['assess', 'Score an alert and asset by hand'],
  ['evaluate-response', 'Evaluate response options'],
  ['approve-response', 'Check approval requirement'],
  ['reversibility', 'Check reversibility'],
  ['counterfactual', 'Run counterfactual analysis'],
  ['verify-containment', 'Check a containment report'],
] as const;

type Values = Record<string, string | number | boolean>;

export default function AnalystTools({ alertId }: { alertId?: string }) {
  const { alerts, deviceMap } = useData();
  const [tool, setTool] = useState<string>(TOOLS[0][0]);
  const [edits, setEdits] = useState<Values>({});
  const [result, setResult] = useState<unknown>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const alert = alerts.data?.find((a) => a.id === alertId);
  const device = deviceMap.get(alert?.device_id ?? '');
  // Same conversion the backend applies: criticality 0-100 -> 1-5.
  const risk = Number.parseInt(device?.criticality ?? '', 10);
  const level = Number.isNaN(risk) ? 3 : Math.max(1, Math.min(5, Math.round(risk / 20)));
  const v: Values = {
    failed_attempts: 0, window_seconds: 60, unique_accounts_targeted: 0, source_ip_flagged: false, corroborating_detection: false,
    asset_criticality: level, data_sensitivity: 3, user_impact: 3, operational_impact: 3,
    confidence_score: Math.round((alert?.confidence?.score ?? 0) * 100), business_risk_score: Number.isNaN(risk) ? 50 : risk,
    response: 'BLOCK_IP', action: 'BLOCK_IP', execution_status: 'PENDING', evidence_available: false, observed_result: 'UNKNOWN',
    ...edits,
  };
  const set = (k: string, x: string | number | boolean) => { setEdits((o) => ({ ...o, [k]: x })); setResult(undefined); };

  const num = (k: string, min: number, max?: number) => (
    <label key={k}><span>{label(k)}{max ? ` (${min}–${max})` : ''}</span>
      <input type="number" required min={min} max={max} step={1} value={String(v[k])} onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))} /></label>
  );
  const pick = (k: string, options: string[], title = label(k)) => (
    <label key={k}><span>{title}</span><select value={String(v[k])} onChange={(e) => set(k, e.target.value)}>{options.map((o) => <option key={o} value={o}>{words(o)}</option>)}</select></label>
  );
  const flag = (k: string) => (
    <label key={k} className="check"><input type="checkbox" checked={v[k] === true} onChange={(e) => set(k, e.target.checked)} /> {label(k)}</label>
  );
  const threat = () => [num('confidence_score', 0, 100), num('business_risk_score', 0, 100), num('asset_criticality', 1, 5)];
  const take = (...keys: string[]) => Object.fromEntries(keys.map((k) => [k, v[k]]));
  const THREAT = ['confidence_score', 'business_risk_score', 'asset_criticality'];

  const body = (): unknown => {
    switch (tool) {
      case 'assess': return {
        alert: take('failed_attempts', 'window_seconds', 'unique_accounts_targeted', 'source_ip_flagged', 'corroborating_detection'),
        asset: take('asset_criticality', 'data_sensitivity', 'user_impact', 'operational_impact'),
      };
      case 'evaluate-response': return take(...THREAT);
      case 'approve-response': return { ...take(...THREAT), proposed_response: v.response };
      case 'reversibility': return take('response');
      case 'counterfactual': return { ...take(...THREAT), baseline_response: v.response };
      default: return { ...take('action', 'execution_status', 'evidence_available', 'observed_result'), expected_result: EXPECTED[String(v.action)] };
    }
  };

  const run = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setBusy(true); setError(''); setResult(undefined);
    try { setResult(await api.post(`/api/intelligence/${tool}`, body())); }
    catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  return (
    <Card title="Analyst what-if tools">
      <p className="origin">These assess and recommend only; they never block or isolate anything. Fields are prefilled from the selected alert where it has the value; check the others before running.</p>
      <div className="tabs">{TOOLS.map(([id, name]) => <button type="button" key={id} className={tool === id ? 'on' : ''} onClick={() => { setTool(id); setResult(undefined); setError(''); }}>{name}</button>)}</div>
      <form className="formgrid" onSubmit={run}>
        {tool === 'assess' && <>
          {num('failed_attempts', 0)}{num('window_seconds', 0)}{num('unique_accounts_targeted', 0)}{flag('source_ip_flagged')}{flag('corroborating_detection')}
          {['asset_criticality', 'data_sensitivity', 'user_impact', 'operational_impact'].map((k) => num(k, 1, 5))}
        </>}
        {tool === 'evaluate-response' && threat()}
        {tool === 'approve-response' && <>{threat()}{pick('response', RESPONSES, 'Proposed response')}</>}
        {tool === 'reversibility' && pick('response', RESPONSES)}
        {tool === 'counterfactual' && <>{threat()}{pick('response', RESPONSES, 'Baseline response')}</>}
        {tool === 'verify-containment' && <>
          {pick('action', RESPONSES.slice(1), 'Reported action')}{pick('execution_status', ['PENDING', 'EXECUTED', 'FAILED'])}
          {pick('observed_result', ['UNKNOWN', 'BLOCKED', 'RESTRICTED', 'ISOLATED', 'NOT_BLOCKED', 'NOT_RESTRICTED', 'NOT_ISOLATED'])}{flag('evidence_available')}
        </>}
        <div><button className="primary" disabled={busy}>{busy ? 'Running…' : 'Run analysis'}</button></div>
      </form>
      {error && <p className="state error">{error}</p>}
      {result !== undefined && <ResultView data={result} />}
    </Card>
  );
}
