// One readable view per backend result. All numbers and text come from the response.
import { go } from '../lib/hooks';
import { DevDetails, Flag, label, Meter, Readable, Tile, words } from './kit';
import { Badge } from './ui';

const low = (v: unknown) => (v === undefined || v === null ? undefined : String(v).toLowerCase());
const NOT_RUN = 'No response action has been carried out.';

const AlertLinks = ({ ids }: { ids: string[] }) => ids.length
  ? <div className="chips">{ids.map((id) => <button type="button" key={id} onClick={() => go('evidence', { alert: id })}>{id} · view evidence</button>)}</div>
  : <p className="state">No alerts raised.</p>;

export function MultiverseView({ data: d }: { data: any }) {
  const cards = [
    { action: d.recommended_response, score: d.response_score, ...d.recommended_details, best: true },
    ...(d.alternatives ?? []),
  ];
  return (
    <>
      <p>{d.reason}</p>
      <div className="compare">
        {cards.map((c: any) => (
          <article key={c.action} className={c.best ? 'recommended' : ''}>
            <h3>{words(c.action)}</h3>
            {c.best && <Flag tone="good">Recommended</Flag>}
            <p className="score">Evaluation score <b>{c.score}</b></p>
            {c.security_effectiveness !== undefined && <Meter title="Security effectiveness" value={c.security_effectiveness} />}
            {c.business_disruption !== undefined && <Meter title="Business disruption" value={c.business_disruption} tone="high" />}
            {c.reversibility !== undefined && <Meter title="Reversibility (used in scoring)" value={c.reversibility} tone="low" />}
          </article>
        ))}
      </div>
    </>
  );
}

export function ApprovalView({ data: d }: { data: any }) {
  return (
    <div className="panel">
      <h4>Approval requirement: {words(d.proposed_response)}</h4>
      <Flag value={d.decision} />
      <p>{d.reason}</p>
    </div>
  );
}

export function ReversibilityView({ data: d }: { data: any }) {
  return (
    <div className="panel">
      <h4>Reversibility of {words(d.response)}</h4>
      <Badge kind="status" value={low(d.reversibility_level)} />
      <Meter title="Reversibility score" value={d.reversibility_score} tone="low" note="Project heuristic, not a recovery guarantee." />
      <Meter title="Recovery effort" value={d.recovery_effort} tone="high" />
      <Meter title="Permanent impact" value={d.permanent_impact} tone="critical" />
      <Meter title="Manual intervention" value={d.manual_intervention} tone="medium" />
    </div>
  );
}

function CounterfactualView({ data: d }: { data: any }) {
  const rows = [{ response: d.baseline_response, ...d.baseline_outcome, baseline: true }, ...(d.counterfactuals ?? [])];
  return (
    <div className="panel scroll">
      <h4>Estimated outcomes compared with {words(d.baseline_response)}</h4>
      <table>
        <thead><tr><th>Response</th><th>Security benefit</th><th>Business cost</th><th>Net outcome</th><th>Against baseline</th></tr></thead>
        <tbody>{rows.map((r: any) => (
          <tr key={r.response} className={r.baseline ? 'on' : ''}>
            <td>{words(r.response)}</td><td>{r.estimated_security_benefit}</td><td>{r.estimated_business_cost}</td><td><b>{r.estimated_net_outcome}</b></td>
            <td>{r.baseline ? 'Baseline' : `${r.difference_from_baseline > 0 ? '+' : ''}${r.difference_from_baseline}`}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="origin">Best estimated alternative: {d.best_estimated_alternative ? words(d.best_estimated_alternative) : 'none'}. Simulation only.</p>
    </div>
  );
}

function ContainmentView({ data: d }: { data: any }) {
  return (
    <div className="panel">
      <h4>Containment report check: {words(d.action)}</h4>
      <Flag value={d.verification_status} />
      <p>{d.reason}</p>
      <div className="tiles"><Tile title="Expected result" value={words(d.expected_result)} /><Tile title="Observed result" value={words(d.observed_result)} /></div>
      <p className="origin">This evaluates the values you reported. It does not observe or control any device.</p>
    </div>
  );
}

function AssessmentView({ data: d }: { data: any }) {
  const c = d.confidence, r = d.business_risk;
  return (
    <div className="grid2">
      <div className="panel">
        <h4>Detection confidence</h4>
        <Badge kind="conf" value={low(c.confidence_level)} />
        <Meter title="Rule-based confidence score" value={c.confidence_score} note="Not a calibrated probability." />
        <h4>Contributing reasons</h4>
        {c.reasons.length ? <ul className="readable-list">{c.reasons.map((x: string) => <li key={x}>{x}</li>)}</ul> : <p className="state">No scoring rule matched.</p>}
      </div>
      <div className="panel">
        <h4>Business risk</h4>
        <Badge kind="sev" value={low(r.business_risk_level)} />
        <Meter title="Business risk score" value={r.business_risk_score} tone={low(r.business_risk_level)} />
      </div>
    </div>
  );
}

/** Response of POST /api/intelligence/assess/{alert_id}, also embedded in lab results. */
export function AlertAssessmentView({ data: d }: { data: any }) {
  if (d.error) return <p className="state error">{d.alert_id}: {d.error}</p>;
  const t = d.threat_assessment ?? {};
  return (
    <>
      <div className="tiles">
        <Tile title="Confidence score" value={`${t.confidence_score} / 100`} note="Not a calibrated probability" />
        <Tile title="Business risk score" value={`${t.business_risk_score} / 100`} />
        <Tile title="Asset criticality" value={`${t.asset_criticality} / 5`} />
        <Tile title="Execution" value={<Flag value={d.execution_status} />} note={d.execution_status === 'NOT_EXECUTED' ? NOT_RUN : undefined} />
      </div>
      {d.recommendation && <MultiverseView data={d.recommendation} />}
      <div className="grid2">
        {d.approval && <ApprovalView data={d.approval} />}
        {d.reversibility && <ReversibilityView data={d.reversibility} />}
      </div>
    </>
  );
}

function LabView({ data: d }: { data: any }) {
  const det = d.detection_result;
  return (
    <>
      <p><b>{d.message}</b></p>
      <Flag tone={d.alerts?.length ? 'warn' : 'good'}>{d.alerts?.length ? `Test ran: detection raised ${d.alerts.length} alert(s)` : 'Test ran: no new alert raised'}</Flag>
      {!!d.alerts?.length && <p className="origin">Each alert below means a detection rule matched the test traffic and its evidence was stored. It does not mean an attack succeeded, and nothing was blocked.</p>}
      <div className="tiles">
        <Tile title="Alerts generated" value={d.alerts_generated} />
        {det && <Tile title="Events analysed" value={det.events_analysed} />}
        {det && <Tile title="Anomalies detected" value={det.anomalies_detected} />}
      </div>
      {det?.minimum_events_required && <p className="state">{det.message}. At least {det.minimum_events_required} events are needed.</p>}
      {!d.alerts?.length && <p className="state">No new alert. Network rules do not repeat an alert for the same source within 5 minutes.</p>}
      {d.alerts?.map((a: any) => {
        const intel = d.response_intelligence.find((r: any) => r.alert_id === a.alert_id);
        return (
          <article key={a.alert_id} className="panel">
            <header className="row">
              <h4>{a.attack_type}</h4><Badge kind="sev" value={low(a.severity)} />
              <button type="button" className="link" onClick={() => go('evidence', { alert: a.alert_id })}>{a.alert_id}</button>
              <button type="button" className="link" onClick={() => go('incidents', { id: `INC-${a.alert_id}` })}>Open incident</button>
            </header>
            <Meter title="Detector score" value={a.confidence} max={1} note={`Rule ${a.rule_name}. Not a calibrated probability.`} />
            <ul className="readable-list">{a.evidence?.map((e: any) => <li key={e.evidence_id}>{e.description}</li>)}</ul>
            {intel && <details><summary>Response assessment{intel.recommendation ? `: ${words(intel.recommendation.recommended_response)} recommended` : ''}</summary><AlertAssessmentView data={intel} /></details>}
          </article>
        );
      })}
    </>
  );
}

function WebView({ data: d }: { data: any }) {
  return (
    <>
      <Flag tone={d.threats_detected ? 'bad' : 'good'}>{d.threats_detected ? `${d.threats_detected} suspicious pattern(s) detected` : 'No listed pattern matched'}</Flag>
      <div className="compare">{d.findings.map((f: any, i: number) => (
        <article key={i}>
          <h3>{words(f.attack_type)}</h3>
          <p className="origin">Matched pattern</p><code className="pattern">{f.matched_pattern}</code>
          <AlertLinks ids={d.alert_ids?.[i] ? [d.alert_ids[i]] : []} />
        </article>
      ))}</div>
    </>
  );
}

function DetectionView({ data: d }: { data: any }) {
  return (
    <>
      <p><b>{d.message}</b></p>
      <div className="grid3">{['port_scan_alerts', 'repeated_connection_alerts', 'failed_login_alerts'].map((k) => (
        <div className="panel" key={k}><h4>{label(k)} ({d[k]?.length ?? 0})</h4><AlertLinks ids={d[k] ?? []} /></div>
      ))}</div>
    </>
  );
}

function AnomalyView({ data: d }: { data: any }) {
  return (
    <>
      <p><b>{d.message}</b></p>
      <div className="tiles">
        <Tile title="Events analysed" value={d.events_analysed} />
        <Tile title="Anomalies detected" value={d.anomalies_detected} />
        {d.minimum_events_required && <Tile title="Events required" value={d.minimum_events_required} />}
      </div>
      <AlertLinks ids={d.alerts ?? []} />
    </>
  );
}

function view(d: any) {
  if (!d || typeof d !== 'object') return <Readable value={d} />;
  if (d.response_intelligence) return <LabView data={d} />;
  if (d.findings) return <WebView data={d} />;
  if (d.port_scan_alerts) return <DetectionView data={d} />;
  if (d.anomalies_detected !== undefined) return <AnomalyView data={d} />;
  if (d.threat_assessment) return <AlertAssessmentView data={d} />;
  if (d.business_risk) return <AssessmentView data={d} />;
  if (d.recommended_response) return <MultiverseView data={d} />;
  if (d.counterfactuals) return <CounterfactualView data={d} />;
  if (d.verification_status) return <ContainmentView data={d} />;
  if (d.reversibility_score !== undefined) return <ReversibilityView data={d} />;
  if (d.decision) return <ApprovalView data={d} />;
  return <div className="panel"><Flag tone="good">Saved by the backend</Flag><Readable value={d} /></div>;
}

export function ResultView({ data }: { data: unknown }) {
  return <div className="result" aria-live="polite">{view(data)}<DevDetails data={data} /></div>;
}
