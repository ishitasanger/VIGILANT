import { Fragment, useEffect, useState } from 'react';
import { api } from '../api/client';
import { DevDetails, Flag, Hash, label, Tile } from '../components/kit';
import { Badge, Card, DeviceLink, Fields, fmtTime, State } from '../components/ui';
import { useData } from '../data';
import { go } from '../lib/hooks';
import type { Evidence } from '../types';

interface Check { busy?: boolean; error?: string; data?: any; at?: Date }

function Section({ title, data }: { title: string; data?: Record<string, unknown> }) {
  if (!data || !Object.keys(data).length) return null;
  return <><h3>{title}</h3><Fields rows={Object.entries(data).map(([k, v]) => [label(k), v])} /></>;
}

export function EvidenceDetail({ e }: { e: Evidence }) {
  return (
    <>
      <Fields rows={[
        ['Description', e.description],
        ['Event type', e.event_type],
        ['Detection rule', e.detection_rule],
        ['Recorded', fmtTime(e.timestamp)],
        ['Source device', <DeviceLink id={e.source_device_id} />],
        ['Destination', e.destination_device_id ? <DeviceLink id={e.destination_device_id} /> : e.destination_address],
        ['Full SHA-256', e.sha256 ? <code className="pattern">{e.sha256}</code> : undefined],
        ['Incident', e.incident_id ? <button type="button" className="link" onClick={() => go('incidents', { id: e.incident_id! })}>{e.incident_id}</button> : <button type="button" className="link" onClick={() => go('incidents', { id: `INC-${e.alert_id}` })}>INC-{e.alert_id}</button>],
      ]} />
      <Section title="Connection details" data={e.connection} />
      <Section title="HTTP / request information" data={e.http} />
    </>
  );
}

const keyOf = (e: Evidence) => `${e.alert_id}:${e.id}`;

export default function EvidencePage({ params }: { params: URLSearchParams }) {
  const { alerts } = useData();
  const alert = params.get('alert') ?? '';
  const [device, setDevice] = useState(params.get('device') ?? '');
  const [type, setType] = useState('');
  const [open, setOpen] = useState(params.get('id') ? `${alert}:${params.get('id')}` : '');
  // Integrity is only ever reported from the backend's verification endpoint.
  const [checks, setChecks] = useState<Record<string, Check>>({});

  const linkedDevice = params.get('device');
  const linkedId = params.get('id');
  useEffect(() => {
    if (linkedDevice !== null) setDevice(linkedDevice);
    if (linkedId !== null) setOpen(`${alert}:${linkedId}`);
  }, [linkedDevice, linkedId, alert]);

  const verify = async (ids: string[]) => {
    setChecks((c) => ({ ...c, ...Object.fromEntries(ids.map((id) => [id, { busy: true }])) }));
    for (const id of ids) {
      let next: Check;
      try { next = { data: await api.verifyEvidence(id), at: new Date() }; }
      catch (e) { next = { error: (e as Error).message }; }
      setChecks((c) => ({ ...c, [id]: next }));
    }
  };

  const records = alerts.data?.filter((a) => !alert || a.id === alert).flatMap((a) => a.evidence);

  return (
    <State res={{ ...alerts, data: records }}>
      {(all) => {
        const needle = device.trim().toLowerCase();
        const shown = all
          .filter((e) => !needle || [e.source_device_id, e.destination_device_id].some((d) => d?.toLowerCase().includes(needle)))
          .filter((e) => !type || e.event_type === type)
          .sort((a, b) => (Date.parse(b.timestamp ?? '') || 0) - (Date.parse(a.timestamp ?? '') || 0));
        const ids = [...new Set(all.map((e) => e.alert_id!))];
        const results = new Map<string, string>(ids.flatMap((id) =>
          (checks[id]?.data?.results ?? []).map((r: any) => [`${r.alert_id}:${r.evidence_id}`, String(r.integrity_status)])));
        const checked = all.filter((e) => results.has(keyOf(e)));
        const valid = checked.filter((e) => results.get(keyOf(e)) === 'VALID').length;
        const invalid = checked.length - valid;
        const busy = ids.some((id) => checks[id]?.busy);
        const errors = ids.filter((id) => checks[id]?.error);
        const reported = alert ? checks[alert]?.data?.overall_integrity : undefined;
        const overall = reported ?? (invalid ? 'WARNING' : all.length && checked.length === all.length ? 'VALID' : undefined);

        return (
          <>
            <div className="tiles">
              <Tile title="Total evidence" value={all.length} />
              <Tile title="Valid evidence" value={checked.length ? valid : '—'} tone="good" />
              <Tile title="Invalid evidence" value={checked.length ? invalid : '—'} tone={invalid ? 'bad' : ''} />
              <Tile title="Overall integrity" tone={overall === 'VALID' ? 'good' : overall ? 'bad' : ''}
                value={overall ? <Flag value={overall} /> : checked.length ? 'Partly checked' : 'Not verified'}
                note={`${checked.length} of ${all.length} records verified`} />
            </div>
            <Card title="Evidence records" mock="evidence"
              extra={<button type="button" className="primary" disabled={busy || !ids.length} onClick={() => verify(ids)}>{busy ? 'Verifying…' : alert ? 'Verify this alert' : `Verify all ${ids.length} alerts`}</button>}>
              <div className="toolbar">
                <label>Alert
                  <select value={alert} onChange={(e) => go('evidence', e.target.value ? { alert: e.target.value } : {})}>
                    <option value="">All alerts</option>
                    {alert && !alerts.data?.some((a) => a.id === alert) && <option>{alert}</option>}
                    {alerts.data?.map((a) => <option key={a.id} value={a.id}>{a.id} {a.title}</option>)}
                  </select>
                </label>
                <label>Device ID <input value={device} onChange={(e) => setDevice(e.target.value)} placeholder="Source or destination" /></label>
                <label>Evidence type
                  <select value={type} onChange={(e) => setType(e.target.value)}>
                    <option value="">All types</option>
                    {[...new Set(all.flatMap((e) => (e.event_type ? [e.event_type] : [])))].map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
              </div>
              {errors.map((id) => <p key={id} className="state error">{id}: {checks[id].error}</p>)}
              {!shown.length ? <p className="state">{all.length ? 'No evidence matches these filters.' : 'No evidence has been recorded. Run a test in the Security lab to create some.'}</p> : (
                <div className="scroll">
                  <table>
                    <thead><tr><th>Evidence</th><th>Alert</th><th>Type</th><th>Severity</th><th>SHA-256</th><th>Verification</th></tr></thead>
                    <tbody>
                      {shown.map((e) => {
                        const k = keyOf(e);
                        const status = results.get(k);
                        const expanded = open === k;
                        return (
                          <Fragment key={k}>
                            <tr className={expanded ? 'on' : ''}>
                              <td><button type="button" className="link" aria-expanded={expanded} onClick={() => setOpen(expanded ? '' : k)}>{expanded ? '▾' : '▸'} #{e.id}</button><br /><small>{fmtTime(e.timestamp)}</small></td>
                              <td><button type="button" className="link" onClick={() => go('evidence', { alert: e.alert_id! })}>{e.alert_id}</button></td>
                              <td>{e.event_type ?? '—'}</td>
                              <td><Badge kind="sev" value={e.severity} /></td>
                              <td><Hash value={e.sha256} /></td>
                              <td>{status ? <Flag value={status}>{status === 'VALID' ? 'Valid' : 'Tampered or missing hash'}</Flag> : <span className="missing">{checks[e.alert_id!]?.busy ? 'Checking…' : 'Not checked'}</span>}</td>
                            </tr>
                            {expanded && <tr><td colSpan={6} className="expanded"><EvidenceDetail e={e} />
                              <button type="button" disabled={checks[e.alert_id!]?.busy} onClick={() => verify([e.alert_id!])}>Verify integrity of alert {e.alert_id}</button>
                            </td></tr>}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {checked.length > 0 && <>
                <p className="origin">Verification recomputes each record’s hash and compares it with the stored value. Verify again to refresh these results.</p>
                <DevDetails data={ids.flatMap((id) => (checks[id]?.data ? [checks[id].data] : []))} />
              </>}
            </Card>
          </>
        );
      }}
    </State>
  );
}
