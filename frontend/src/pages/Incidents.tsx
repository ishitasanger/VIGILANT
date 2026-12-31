// Incident workflow: DETECT → TRACE → ASSESS → DEFEND → VERIFY.
// Analysis, recommendation, approval rules and verification belong to the backend.
import { useState } from 'react';
import { api, isMock } from '../api/client';
import AnalystTools from '../components/AnalystTools';
import { DevDetails, Flag, Meter, Readable, words } from '../components/kit';
import { ApprovalView, ReversibilityView } from '../components/results';
import { Badge, Card, DeviceLink, Fields, fmtTime, State } from '../components/ui';
import { useData } from '../data';
import { go, useResource } from '../lib/hooks';
import type { Analysis, ResponseOption } from '../types';

const AWAITING = ['pending', 'pending_approval', 'proposed'];
const DECIDED = ['approved', 'rejected', 'executed', 'completed', 'verified', 'failed'];

function Verification({ response }: { response: ResponseOption }) {
  const res = useResource(`verify:${response.id}:${response.status}`, () => api.verification(response.id));
  return (
    <div className="panel">
      <State res={res}>
        {(v) => (
          <>
            <header className="row"><h4>{response.title ?? response.id}</h4><Badge kind="status" value={response.status} /></header>
            <Fields rows={[
              ['Analyst', response.analyst],
              ['Decided at', fmtTime(response.decided_at)],
              ['Verification', <Flag value={v.status} />],
              ['Summary', v.summary],
            ]} />
            <ul className="readable-list">{v.checks.map((c, i) => <li key={i}><b>{c.name}</b> <Flag value={c.result} /> <small>{c.detail}</small></li>)}</ul>
          </>
        )}
      </State>
    </div>
  );
}

const ROWS: [string, (r: ResponseOption) => React.ReactNode][] = [
  ['Evaluation score', (r) => r.score ?? '—'],
  ['Security effectiveness', (r) => r.security_effectiveness === undefined ? <Readable value={r.expected_effect} /> : <Meter title="Rating" value={r.security_effectiveness} />],
  ['Business disruption', (r) => r.business_disruption === undefined ? <Readable value={r.disruption} /> : <Meter title="Rating" value={r.business_disruption} tone="high" />],
  ['Reversibility', (r) => <>{r.reversibility_score !== undefined && <Meter title="Heuristic" value={r.reversibility_score} tone="low" />}<small>{r.reversibility}</small></>],
  ['Counterfactual', (r) => <small>{r.counterfactual}</small>],
  ['Decision', (r) => <Badge kind="status" value={r.status} />],
];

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
    <Card title="4 · Compare responses and decide" mock="responses">
      <State res={res} empty={(d) => !d.length} emptyText="No response options have been generated for this incident.">
        {(options) => {
          const best = options.find((r) => r.recommended) ?? options[0];
          const decided = options.filter((r) => DECIDED.includes(r.status ?? ''));
          const alternatives = options.filter((r) => r !== best);
          const next = [...alternatives].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
          const card = (r: ResponseOption) => (
            <article key={r.id} className={r === best ? 'recommended' : ''}>
              <header className="row"><h4>{r.title ?? r.id}</h4><Badge kind="status" value={r.status} /></header>
              {r === best && <Flag tone="good">Recommended</Flag>}
              <p className="score">Evaluation score <b>{r.score ?? '—'}</b></p>
              {r.security_effectiveness !== undefined && <Meter title="Security effectiveness" value={r.security_effectiveness} />}
              {r.business_disruption !== undefined && <Meter title="Business disruption" value={r.business_disruption} tone="high" />}
              {r.reversibility_score !== undefined && <Meter title="Reversibility (heuristic)" value={r.reversibility_score} tone="low" />}
              {r === best && <>
                <p><b>Why this one:</b> {r.rationale ?? 'No rationale supplied.'}{next?.score !== undefined && r.score !== undefined && r.score > 0 && ` It scored ${r.score}; the next best, ${next.title}, scored ${next.score}.`}</p>
              </>}
              <p className="origin">{r.counterfactual}</p>
              {AWAITING.includes(r.status ?? '') ? <div className="actions">
                <button type="button" className={r === best ? 'primary' : ''} disabled={busy} onClick={() => { setPending({ id: r.id, decision: 'approve' }); setFailure(''); }}>Approve…</button>
                <button type="button" disabled={busy} onClick={() => { setPending({ id: r.id, decision: 'reject' }); setFailure(''); }}>Reject…</button>
              </div> : <small>Decision recorded</small>}
            </article>
          );
          return (
            <>
              <p className="origin">{best.description}</p>
              <div className="compare single">{card(best)}</div>
              <h3>Alternatives ({alternatives.length})</h3>
              {alternatives.length ? <div className="compare">{alternatives.map(card)}</div> : <p className="state">The backend returned no alternatives for this alert.</p>}
              {pending && (
                <div className="confirm panel">
                  <p>Record <b>{pending.decision === 'approve' ? 'approval' : 'rejection'}</b> of “{options.find((r) => r.id === pending.id)?.title}”? This saves your decision only; nothing is executed on any device{isMock('responses') ? ' (mock data)' : ''}.</p>
                  <input value={analyst} onChange={(e) => setAnalyst(e.target.value)} placeholder="Your name" aria-label="Analyst name" maxLength={120} autoFocus />
                  <button type="button" className="primary" disabled={busy || analyst.trim().length < 2} onClick={confirm}>{busy ? 'Saving…' : 'Record decision'}</button>
                  <button type="button" disabled={busy} onClick={() => setPending(undefined)}>Cancel</button>
                </div>
              )}
              {failure && <p className="state error">{failure}</p>}
              <h3>Comparison</h3>
              <div className="scroll">
                <table className="matrix-table">
                  <thead><tr><th />{options.map((r) => <th key={r.id} className={r.recommended ? 'pick' : ''}>{r.title ?? r.id}{r.recommended && ' ★'}</th>)}</tr></thead>
                  <tbody>
                    {ROWS.map(([name, cell]) => <tr key={name}><th scope="row">{name}</th>{options.map((r) => <td key={r.id} className={r.recommended ? 'pick' : ''}>{cell(r)}</td>)}</tr>)}
                  </tbody>
                </table>
              </div>
              <h3>5 · Saved analyst decisions</h3>
              {decided.length ? <div className="grid2">{decided.map((r) => <Verification key={r.id} response={r} />)}</div> : <p className="state">No decision recorded yet.</p>}
              <DevDetails data={options} />
            </>
          );
        }}
      </State>
    </Card>
  );
}

/** The backend's own approval and reversibility rules for the stored alert. */
function ResponseAssessment({ alertId }: { alertId: string }) {
  const res = useResource(`assess:${alertId}`, () => api.post(`/api/intelligence/assess/${encodeURIComponent(alertId)}`) as Promise<any>);
  if (res.error?.status === 404) return <p className="state">A response assessment needs the source to be a registered device. Register it on the Network map page.</p>;
  return (
    <State res={res}>
      {(d) => <><div className="grid2"><ApprovalView data={d.approval} /><ReversibilityView data={d.reversibility} /></div><DevDetails data={d} /></>}
    </State>
  );
}

function Assessment({ a }: { a: Analysis }) {
  const c = a.confidence, r = a.risk;
  return (
    <>
      <div className="grid2">
        <div className="panel">
          <h4>Detection confidence</h4>
          <Badge kind="conf" value={c?.level} />
          <Meter title="Detector score" value={c?.score} max={c?.score !== undefined && c.score <= 1 ? 1 : 100} note={c?.scale} />
          {c?.explanation && <p>{c.explanation}</p>}
          <ul className="readable-list">{c?.factors?.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
        <div className="panel">
          <h4>Business risk</h4>
          <Badge kind="sev" value={r?.priority} />
          <Meter title="Risk score" value={r?.score} tone={r?.priority} note={r?.scale} />
          <Fields rows={[['Business impact', r?.business_impact], ['Basis', r?.rationale]]} />
        </div>
      </div>
      {!!a.owasp?.length && <><h3>OWASP findings</h3>{a.owasp.map((o, i) => <p key={i}><span className="badge">{o.name}</span> {o.detail}</p>)}</>}
      {!!a.attack_paths?.length && <><h3>Potential paths to critical assets</h3><ul className="readable-list">{a.attack_paths.map((p) => <li key={p.id}>{p.device_ids.map((d, i) => <span key={d}>{i > 0 && ' → '}<DeviceLink id={d} /></span>)}</li>)}</ul></>}
      {a.blast_radius && <p className="origin">{a.blast_radius.reachable_device_ids.length} potentially reachable device(s). {a.blast_radius.note}</p>}
      <DevDetails data={a} />
    </>
  );
}

function Detail({ id }: { id: string }) {
  const { alerts } = useData();
  const incident = useResource(`incident:${id}`, () => api.incident(id));
  const analysis = useResource(`analysis:${id}`, () => api.analysis(id));
  const alertId = id.replace(/^INC-/, '');
  const related = alerts.data?.filter((a) => a.incident_id === id || a.id === alertId) ?? [];

  return (
    <State res={incident}>
      {(i) => (
        <>
          <Card title="1 · Detect and trace" mock="incidents">
            <header className="row"><h2>{i.title ?? i.id}</h2><Badge kind="sev" value={i.severity} /><Badge kind="status" value={i.status} /></header>
            <Fields rows={[
              ['Incident', i.id],
              ['Opened', fmtTime(i.created_at)],
              ['Source device', <DeviceLink id={i.source_device_id} />],
              ['Source address', related[0]?.source_ip],
              ['Destination address', related[0]?.destination_ip],
              ['Detection rule', related[0]?.rule],
              ['Evidence records', i.evidence_count],
            ]} />
            <div className="actions">
              <button type="button" onClick={() => go('evidence', { alert: related[0]?.id ?? alertId })}>Open evidence</button>
              {i.source_device_id && <>
                <button type="button" onClick={() => go('paths', { source: i.source_device_id! })}>Attack paths</button>
                <button type="button" onClick={() => go('blast', { source: i.source_device_id! })}>Blast radius</button>
              </>}
            </div>
          </Card>
          <Card title="2 · Assess the incident" mock="analysis"><State res={analysis}>{(a) => <Assessment a={a} />}</State></Card>
          {!isMock('responses') && <Card title="3 · Response assessment"><ResponseAssessment alertId={alertId} /></Card>}
          <Responses incidentId={id} />
        </>
      )}
    </State>
  );
}

export default function Incidents({ params }: { params: URLSearchParams }) {
  const { incidents } = useData();
  const [query, setQuery] = useState('');
  const id = params.get('id') ?? incidents.data?.[0]?.id;
  const match = query.trim().toLowerCase();
  return (
    <>
      <div className="notice">Each incident is one security alert; multi-alert correlation is not implemented. Decisions are stored, but containment is never executed by this application.</div>
      <div className="workbench">
        <Card title="Alert queue">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search alerts" aria-label="Search alerts" />
          <State res={incidents} empty={(d) => !d.length} emptyText="No incidents recorded. Run a test in the Security lab.">
            {(list) => (
              <div className="list queue">
                {list.filter((i) => `${i.id} ${i.title} ${i.severity}`.toLowerCase().includes(match)).map((i) => (
                  <button type="button" key={i.id} className={i.id === id ? 'on' : ''} aria-current={i.id === id} onClick={() => go('incidents', { id: i.id })}>
                    <b>{words(i.title ?? i.id)}</b><Badge kind="sev" value={i.severity} />
                    <small>{i.id.replace(/^INC-/, '')} · {fmtTime(i.created_at)}</small>
                  </button>
                ))}
              </div>
            )}
          </State>
        </Card>
        <div>{id ? <Detail key={id} id={id} /> : <p className="state">Select an alert to review it.</p>}</div>
      </div>
      <AnalystTools key={id} alertId={id?.replace(/^INC-/, '')} />
    </>
  );
}
