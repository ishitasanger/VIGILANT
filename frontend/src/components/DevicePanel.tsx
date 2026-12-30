import { useEffect } from 'react';
import { api } from '../api/client';
import { incidentsFor, useData } from '../data';
import { go, useResource } from '../lib/hooks';
import { Badge, DeviceLink, Fields, fmtTime } from './ui';

export default function DevicePanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { deviceMap, alerts, incidents, graph } = useData();
  const device = deviceMap.get(id);
  const related = incidentsFor(incidents.data ?? [], id);
  const ids = related.map((i) => i.id);
  const evidence = useResource(ids.length ? `dev-evidence:${id}:${ids.join()}` : null, async () =>
    (await Promise.all(ids.map(api.evidence)))
      .flat()
      .filter((e) => e.source_device_id === id || e.destination_device_id === id),
  );

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const connections = (graph.data?.edges ?? []).filter((e) => e.source === id || e.target === id);
  const deviceAlerts = (alerts.data ?? []).filter((a) => a.device_id === id);
  const link = (page: string, params: Record<string, string>) => () => {
    onClose();
    go(page, params);
  };

  return (
    <aside className="drawer" aria-label="Device details">
      <header>
        <h2>{device?.name ?? id}</h2>
        <button onClick={onClose}>Close</button>
      </header>
      {!device && <p className="state">This device is not in the inventory returned by the backend.</p>}
      <Fields rows={[
        ['Device ID', id],
        ['Name', device?.name],
        ['IP address', device?.ip],
        ['Type', device?.type],
        ['Business criticality', device?.criticality],
        ['Current status', <Badge kind="status" value={device?.status} />],
      ]} />
      <div className="actions">
        <button onClick={link('paths', { source: id })}>Attack paths</button>
        <button onClick={link('blast', { source: id })}>Blast radius</button>
        <button onClick={link('evidence', { device: id })}>Evidence</button>
      </div>

      <h3>Related incidents ({related.length})</h3>
      {incidents.data === undefined ? <p className="state">Incidents unavailable.</p> : related.length === 0 && <p className="state">None recorded.</p>}
      <ul>
        {related.map((i) => (
          <li key={i.id}>
            <button className="link" onClick={link('incidents', { id: i.id })}>{i.id}</button> {i.title} <Badge kind="status" value={i.status} />
          </li>
        ))}
      </ul>

      <h3>Alerts ({deviceAlerts.length})</h3>
      {alerts.data === undefined ? <p className="state">Alerts unavailable.</p> : deviceAlerts.length === 0 && <p className="state">None recorded.</p>}
      <ul>
        {deviceAlerts.map((a) => (
          <li key={a.id}>
            <Badge kind="sev" value={a.severity} /> {a.title ?? a.id} <small>{fmtTime(a.timestamp)}</small>
          </li>
        ))}
      </ul>

      <h3>Evidence</h3>
      {ids.length === 0 ? <p className="state">No related incidents, so no evidence to list.</p>
        : evidence.loading ? <p className="state">Loading…</p>
        : evidence.error && !evidence.data ? <p className="state error">{evidence.error.message}</p>
        : evidence.data?.length === 0 && <p className="state">No evidence records name this device.</p>}
      <ul>
        {evidence.data?.map((e) => (
          <li key={e.id}>
            <button className="link" onClick={link('evidence', { incident: e.incident_id!, id: e.id })}>{e.id}</button>{' '}
            {e.description ?? e.event_type}
          </li>
        ))}
      </ul>

      <h3>Connections ({connections.length})</h3>
      {graph.data === undefined ? <p className="state">Network graph unavailable.</p> : connections.length === 0 && <p className="state">None recorded.</p>}
      <ul>
        {connections.map((e) => (
          <li key={e.id}>
            {e.source === id ? '→ to ' : '← from '}
            <DeviceLink id={e.source === id ? e.target : e.source} /> {e.protocol}{e.port && `/${e.port}`}
            <span className={`tag ${e.basis}`}>{e.basis === 'inferred' ? 'potential' : e.basis}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
