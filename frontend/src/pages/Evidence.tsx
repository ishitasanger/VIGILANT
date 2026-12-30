import { useEffect, useState } from 'react';
import { api } from '../api/client';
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
  const { incidents } = useData();
  const incident = params.get('incident') ?? '';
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

  const ids = incident ? [incident] : incidents.data?.map((i) => i.id);
  const evidence = useResource(ids ? `evidence:${ids.join()}` : null, async () => {
    const results = await Promise.allSettled(ids!.map(api.evidence));
    const failed = results.flatMap((r, i) => (r.status === 'rejected' ? [ids![i]] : []));
    if (ids!.length && failed.length === ids!.length) throw (results[0] as PromiseRejectedResult).reason;
    return { records: results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])), failed };
  });
  // Without the incident list there is nothing to iterate over.
  const res = ids ? evidence : { ...evidence, loading: incidents.loading, error: incidents.error, reload: incidents.reload };

  return (
    <Card title="Evidence Vault" mock="evidence">
      <div className="toolbar">
        <label>Incident{' '}
          <select value={incident} onChange={(e) => go('evidence', e.target.value ? { incident: e.target.value } : {})}>
            <option value="">All incidents</option>
            {incident && !incidents.data?.some((i) => i.id === incident) && <option>{incident}</option>}
            {incidents.data?.map((i) => <option key={i.id}>{i.id}</option>)}
          </select>
        </label>
        <label>Device ID <input value={device} onChange={(e) => setDevice(e.target.value)} placeholder="source or destination" /></label>
        <label>Event type{' '}
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option>
            {[...new Set(evidence.data?.records.flatMap((e) => (e.event_type ? [e.event_type] : [])))].map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <State res={res}>
        {({ records, failed }) => {
          const needle = device.trim().toLowerCase();
          const shown = records
            .filter((e) => !needle || [e.source_device_id, e.destination_device_id].some((d) => d?.toLowerCase().includes(needle)))
            .filter((e) => !type || e.event_type === type)
            .sort((a, b) => (Date.parse(b.timestamp ?? '') || 0) - (Date.parse(a.timestamp ?? '') || 0));
          const active = shown.find((e) => e.id === picked) ?? shown[0];
          return (
            <>
              {failed.length > 0 && <p className="stale">Evidence could not be loaded for: {failed.join(', ')}. This list is incomplete.</p>}
              {!active ? <p className="state">{records.length ? 'No evidence matches these filters.' : 'No evidence has been recorded.'}</p> : (
                <div className="split">
                  <table>
                    <thead><tr><th>Evidence</th><th>Time</th><th>Source</th><th>Type</th><th>Severity</th></tr></thead>
                    <tbody>
                      {shown.map((e) => (
                        <tr key={`${e.incident_id}:${e.id}`} className={e === active ? 'on' : ''}>
                          <td><button className="link" onClick={() => setPicked(e.id)}>{e.id}</button><br /><small>{e.incident_id}</small></td>
                          <td>{fmtTime(e.timestamp) ?? '—'}</td>
                          <td><DeviceLink id={e.source_device_id} /></td>
                          <td>{e.event_type ?? '—'}</td>
                          <td><Badge kind="sev" value={e.severity} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="inspector"><EvidenceDetail e={active} /></div>
                </div>
              )}
            </>
          );
        }}
      </State>
    </Card>
  );
}
