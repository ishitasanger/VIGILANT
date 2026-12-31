// Incident workflow: DETECT → TRACE → ASSESS → DEFEND → VERIFY.
// Analysis, recommendation, approval rules and verification belong to the backend.
import { useState } from 'react';
import { api, isMock } from '../api/client';
import { ApiForm } from '../components/ApiForm';
import { Badge, Card, confidenceText, DeviceLink, Fields, fmtTime, State } from '../components/ui';
import { useData } from '../data';
import { go, useResource } from '../lib/hooks';
import type { ResponseOption } from '../types';

const AWAITING = ['pending_approval', 'proposed'];
const DECIDED = ['approved', 'executed', 'completed', 'verified', 'failed'];

function Verification({ response }: { response: ResponseOption }) {
  const res = useResource(`verify:${response.id}`, () => api.verification(response.id));
  return (
    <Card title={`Verification: ${response.title ?? response.id}`} mock="verification">
      <State res={res}>
        {(v) => (
          <>
            <Fields rows={[
              ['Result', <Badge kind="status" value={v.status} />],
              ['Summary', v.summary],
              ['Verified at', fmtTime(v.verified_at)],
            ]} />
            {v.checks.length === 0 ? <p className="state">No verification checks reported.</p> : (
              <ul>{v.checks.map((c, i) => <li key={i}><Badge kind="status" value={c.result} /> {c.name} {c.detail && `– ${c.detail}`}</li>)}</ul>
            )}
          </>
        )}
      </State>
    </Card>
  );
}

function Responses({ incidentId }: { incidentId: string }) {
  const res = useResource(`responses:${incidentId}`, () => api.responses(incidentId));
  const [analyst, setAnalyst] = useState('');
  const [pending, setPending] = useState<{ id: string; decision: 'approve' | 'reject' }>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  const confirm = async () => {
    if (!pending || busy) return;
    setBusy(true);
    setFailure('');
    try {
      await api.decide(pending.id, pending.decision, analyst.trim());
      setPending(undefined);
    } catch (e) {
      setFailure(`${(e as Error).message}. Check the current status before trying again.`);
    }
    setBusy(false);
    res.reload();
  };

  return (
    <Card title="4 · Defend: containment strategies" mock="responses">
      <State res={res} empty={(d) => !d.length} emptyText="No response options have been generated for this incident.">
        {(options) => (
          <>
            <div className="compare">
              {options.map((r) => (
                <article key={r.id} className={r.recommended ? 'recommended' : ''}>
                  <h3>{r.title ?? r.id}</h3>
                  <p>{r.recommended && <span className="tag observed">RECOMMENDED BY RESPONSE ENGINE</span>} <Badge kind="status" value={r.status} /></p>
                  <Fields rows={[
                    ['Why', r.rationale],
                    ['Actions', r.actions.length ? r.actions.join('; ') : undefined],
                    ['Disruption', r.disruption],
                    ['Affected services', r.affected_services ? r.affected_services.join(', ') : undefined],
                    ['Reversibility', r.reversibility],
                    ['Expected effect', r.expected_effect],
                    ['Counterfactual', r.counterfactual],
                  ]} />
                  {AWAITING.includes(r.status ?? '') && (
                    pending?.id === r.id ? (
                      <div className="confirm">
                        <p>Confirm: <b>{pending.decision}</b> this response{isMock('responses') ? ' (mock only, nothing is executed)' : ''}?</p>
                        <input value={analyst} onChange={(e) => setAnalyst(e.target.value)} placeholder="Your name (required)" />
                        <button disabled={busy || !analyst.trim()} onClick={confirm}>{busy ? 'Sending…' : 'Confirm'}</button>
                        <button disabled={busy} onClick={() => setPending(undefined)}>Cancel</button>
                      </div>
                    ) : (
                      <div className="actions">
                        <button className="primary" disabled={busy} onClick={() => { setPending({ id: r.id, decision: 'approve' }); setFailure(''); }}>Approve…</button>
                        <button disabled={busy} onClick={() => { setPending({ id: r.id, decision: 'reject' }); setFailure(''); }}>Reject…</button>
                      </div>
                    )
                  )}
                </article>
              ))}
            </div>
            {failure && <p className="state error">{failure}</p>}
            <h2>5 · Verify</h2>
            {options.filter((r) => DECIDED.includes(r.status ?? '')).map((r) => <Verification key={r.id} response={r} />)}
            {!options.some((r) => DECIDED.includes(r.status ?? '')) && <p className="state">Nothing approved yet, so nothing to verify.</p>}
          </>
        )}
      </State>
    </Card>
  );
}

function Detail({ id }: { id: string }) {
  const { alerts } = useData();
  const incident = useResource(`incident:${id}`, () => api.incident(id));
  const analysis = useResource(`analysis:${id}`, () => api.analysis(id));
  const related = alerts.data?.filter((a) => a.incident_id === id);

  return (
    <State res={incident}>
      {(i) => (
        <>
          <div className="grid2">
            <Card title="1 · Detect" mock="incidents">
              <Fields rows={[
                ['Incident', `${i.id} ${i.title ?? ''}`],
                ['Status', <Badge kind="status" value={i.status} />],
                ['Severity', <Badge kind="sev" value={i.severity} />],
                ['Opened', fmtTime(i.created_at)],
              ]} />
              <ul>{related?.map((a) => <li key={a.id}><Badge kind="sev" value={a.severity} /> {a.title} <small>{a.rule}</small></li>)}</ul>
              <button onClick={() => go('evidence', related?.[0] ? { alert: related[0].id } : {})}>Open evidence</button>
            </Card>
            <Card title="2 · Trace">
              <Fields rows={[['Source device', <DeviceLink id={i.source_device_id} />]]} />
              <p>{i.device_ids.map((d) => <DeviceLink key={d} id={d} />)}</p>
              {i.source_device_id && (
                <div className="actions">
                  <button onClick={() => go('paths', { source: i.source_device_id! })}>Attack paths</button>
                  <button onClick={() => go('blast', { source: i.source_device_id! })}>Blast radius</button>
                </div>
              )}
            </Card>
          </div>
          <Card title="3 · Assess" mock="analysis">
            <State res={analysis}>
              {(a) => (
                <Fields rows={[
                  ['Confidence label', <Badge kind="conf" value={a.confidence?.level} />],
                  ['Confidence score', confidenceText(a.confidence?.score, a.confidence?.scale)],
                  ['Confidence explanation', a.confidence?.explanation],
                  ['Risk priority', a.risk?.priority],
                  ['Risk score', a.risk?.score === undefined ? undefined : `${a.risk.score} (${a.risk.scale ?? 'scale not documented'})`],
                  ['Business impact', a.risk?.business_impact],
                  ['Risk rationale', a.risk?.rationale],
                  ['OWASP findings', a.owasp?.length ? a.owasp.map((o) => [o.id, o.name, o.detail].filter(Boolean).join(' · ')).join('; ') : undefined],
                ]} />
              )}
            </State>
          </Card>
          <Responses key={id} incidentId={id} />
        </>
      )}
    </State>
  );
}

const INTELLIGENCE: [string, string][] = [
  ['Assess stored alert', '/api/intelligence/assess/{alert_id}'],
  ['Assess supplied alert and asset', '/api/intelligence/assess'],
  ['Evaluate response options', '/api/intelligence/evaluate-response'],
  ['Evaluate approval', '/api/intelligence/approve-response'],
  ['Evaluate reversibility', '/api/intelligence/reversibility'],
  ['Counterfactual analysis', '/api/intelligence/counterfactual'],
  ['Verify containment', '/api/intelligence/verify-containment'],
];

// The fields the backend's confidence and risk engines read. Edit before sending.
const EXAMPLE = {
  alert: JSON.stringify({ failed_attempts: 10, window_seconds: 60, unique_accounts_targeted: 1, source_ip_flagged: false, corroborating_detection: false }, null, 2),
  asset: JSON.stringify({ asset_criticality: 3, data_sensitivity: 3, user_impact: 3, operational_impact: 3 }, null, 2),
};

function Intelligence() {
  const { alerts, refresh } = useData();
  const [path, setPath] = useState(INTELLIGENCE[0][1]);
  const [alert, setAlert] = useState('');
  const label = INTELLIGENCE.find(([, p]) => p === path)![0];
  return (
    <Card title="Response Intelligence">
      <p className="origin">These operations assess and recommend. They do not block, restrict or isolate anything.</p>
      <div className="toolbar">
        <label>Operation{' '}
          <select value={path} onChange={(e) => setPath(e.target.value)}>
            {INTELLIGENCE.map(([name, p]) => <option key={p} value={p}>{name}</option>)}
          </select>
        </label>
        <label>Alert{' '}
          <select value={alert} onChange={(e) => setAlert(e.target.value)}>
            <option value="">Select an alert</option>
            {alerts.data?.map((a) => <option key={a.id} value={a.id}>{a.id} {a.title}</option>)}
          </select>
        </label>
      </div>
      {path === '/api/intelligence/assess/{alert_id}' && (
        <p className="notice">Known backend issue: this operation reads the stored 0–1 confidence as 0–100, so it returns MONITOR for every alert. Lab results convert it correctly.</p>
      )}
      <ApiForm key={path} path={path} label={label} onDone={refresh}
        preset={path === '/api/intelligence/assess' ? EXAMPLE : alert ? { alert_id: alert } : {}} />
    </Card>
  );
}

export default function Incidents({ params }: { params: URLSearchParams }) {
  const { incidents } = useData();
  const id = params.get('id') ?? incidents.data?.[0]?.id;
  return (
    <>
      <State res={incidents} empty={(d) => !d.length && !id} emptyText="No incidents recorded.">
        {(list) => (
          <div className="tabs">
            {list.map((i) => (
              <button key={i.id} className={i.id === id ? 'on' : ''} onClick={() => go('incidents', { id: i.id })}>
                {i.id} <Badge kind="sev" value={i.severity} />
              </button>
            ))}
          </div>
        )}
      </State>
      {id && <Detail key={id} id={id} />}
      <Intelligence />
    </>
  );
}
