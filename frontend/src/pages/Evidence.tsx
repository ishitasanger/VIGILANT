import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Result } from '../components/ApiForm';
import { Badge, Card, DeviceLink, Fields, fmtTime, State, Value } from '../components/ui';
import { useData } from '../data';
import { go, useResource } from '../lib/hooks';
import type { Evidence } from '../types';

function Section({ title, data }: { title: string; data?: Record<string, unknown> }) {
  return (
    <>
      <h3>{title}</h3>
      {data === undefined ? <p><Value v={undefined} /></p>
        : Object.keys(data).length === 0 ? <p className="empty">(empty value)</p>
        : <Fields rows={Object.entries(data)} />}
    </>
  );
}

export function EvidenceDetail({ e }: { e: Evidence }) {
  return (
    <>
      <Fields rows={[
        ['Evidence ID', e.id],
        ['Alert ID', e.alert_id],
        ['Stored SHA-256', e.sha256],
        ['Incident ID', e.incident_id ? <button className="link" onClick={() => go('incidents', { id: e.incident_id! })}>{e.incident_id}</button> : undefined],
        ['Event ID', e.event_id],
        ['Source device', <DeviceLink id={e.source_device_id} />],
        ['Destination', e.destination_device_id ? <DeviceLink id={e.destination_device_id} /> : e.destination_address],
        ['Timestamp', fmtTime(e.timestamp)],
        ['Event type', e.event_type],
        ['Detection rule', e.detection_rule],
        ['Severity', <Badge kind="sev" value={e.severity} />],
        ['Description', e.description],
      ]} />
      <Section title="Connection details" data={e.connection} />
      <Section title="HTTP / request information" data={e.http} />
    </>
  );
}

export default function EvidencePage({ params }: { params: URLSearchParams }) {
  const { alerts } = useData();
  const alert = params.get('alert') ?? '';
  const [device, setDevice] = useState(params.get('device') ?? '');
  const [type, setType] = useState('');
  const [picked, setPicked] = useState(params.get('id') ?? '');

  // Follow deep links that arrive while this page is already open.
  const linkedDevice = params.get('device');
  const linkedId = params.get('id');
  useEffect(() => {
    if (linkedDevice !== null) setDevice(linkedDevice);
    if (linkedId !== null) setPicked(linkedId);
  }, [linkedDevice, linkedId]);

  const detail = useResource(alert ? `alert:${alert}` : null, () => api.alert(alert));
  const records = alerts.data?.filter((a) => !alert || a.id === alert).flatMap((a) => a.evidence);
  const res = { ...alerts, data: records };

  // Integrity is only ever reported from the backend's verification endpoint.
  const [check, setCheck] = useState<{ alert: string; data?: any; error?: string; busy?: boolean }>();
  const verify = async (id: string) => {
    setCheck({ alert: id, busy: true });
    try {
      setCheck({ alert: id, data: await api.verifyEvidence(id) });
    } catch (e) {
      setCheck({ alert: id, error: (e as Error).message });
    }
  };

  return (
    <Card title="Evidence Vault" mock="evidence">
      <div className="toolbar">
        <label>Alert{' '}
          <select value={alert} onChange={(e) => go('evidence', e.target.value ? { alert: e.target.value } : {})}>
            <option value="">All alerts</option>
            {alert && !alerts.data?.some((a) => a.id === alert) && <option>{alert}</option>}
            {alerts.data?.map((a) => <option key={a.id} value={a.id}>{a.id} {a.title}</option>)}
          </select>
        </label>
        <label>Device ID <input value={device} onChange={(e) => setDevice(e.target.value)} placeholder="source or destination" /></label>
        <label>Event type{' '}
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option>
            {[...new Set(records?.flatMap((e) => (e.event_type ? [e.event_type] : [])))].map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      {alert && (
        <details>
          <summary>Alert {alert} details</summary>
          <State res={detail}>{(d) => <Result data={d} />}</State>
        </details>
      )}
      <State res={res}>
        {(records) => {
          const needle = device.trim().toLowerCase();
          const shown = records
            .filter((e) => !needle || [e.source_device_id, e.destination_device_id].some((d) => d?.toLowerCase().includes(needle)))
            .filter((e) => !type || e.event_type === type)
            .sort((a, b) => (Date.parse(b.timestamp ?? '') || 0) - (Date.parse(a.timestamp ?? '') || 0));
          const active = shown.find((e) => e.id === picked) ?? shown[0];
          return (
            <>
              {!active ? <p className="state">{records.length ? 'No evidence matches these filters.' : 'No evidence has been recorded.'}</p> : (
                <div className="split">
                  <table>
                    <thead><tr><th>Evidence</th><th>Time</th><th>Source</th><th>Type</th><th>Severity</th></tr></thead>
                    <tbody>
                      {shown.map((e) => (
                        <tr key={`${e.alert_id}:${e.id}`} className={e === active ? 'on' : ''}>
                          <td><button className="link" onClick={() => setPicked(e.id)}>{e.id}</button><br /><small>alert {e.alert_id}</small></td>
                          <td>{fmtTime(e.timestamp) ?? '—'}</td>
                          <td><DeviceLink id={e.source_device_id} /></td>
                          <td>{e.event_type ?? '—'}</td>
                          <td><Badge kind="sev" value={e.severity} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="inspector">
                    <div className="actions">
                      <button disabled={check?.busy} onClick={() => verify(active.alert_id!)}>
                        {check?.busy ? 'Verifying…' : `Verify integrity of alert ${active.alert_id}`}
                      </button>
                    </div>
                    {check && check.alert === active.alert_id && (
                      <>
                        {check.error && <p className="state error">{check.error}</p>}
                        {check.data && <Result data={check.data} />}
                      </>
                    )}
                    <EvidenceDetail e={active} />
                  </div>
                </div>
              )}
            </>
          );
        }}
      </State>
    </Card>
  );
}
