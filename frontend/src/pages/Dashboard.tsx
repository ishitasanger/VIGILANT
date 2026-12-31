import { api } from '../api/client';
import { ApiForm } from '../components/ApiForm';
import { Badge, Card, DeviceLink, fmtTime, State } from '../components/ui';
import { isActive, useData } from '../data';
import { go, useResource } from '../lib/hooks';

const byNewest = <T,>(key: (x: T) => string | undefined) => (a: T, b: T) =>
  (Date.parse(key(b) ?? '') || 0) - (Date.parse(key(a) ?? '') || 0);

export default function Dashboard() {
  const { devices, alerts, events, incidents, graph, refresh } = useData();
  const health = useResource('health', api.health);
  const anomalies = useResource('anomaly-alerts', api.anomalyAlerts);

  const count = <T,>(list: T[] | undefined, f: (x: T) => boolean = () => true) => list?.filter(f).length;
  const stats: [string, number | undefined, string, string][] = [
    ['Monitored devices', count(devices.data), '', 'network'],
    ['Security alerts', count(alerts.data), '', 'evidence'],
    ['Critical alerts', count(alerts.data, (a) => a.severity === 'critical'), 'sev-critical', 'evidence'],
    ['High alerts', count(alerts.data, (a) => a.severity === 'high'), 'sev-high', 'evidence'],
    ['Active incidents', count(incidents.data, isActive), 'sev-medium', 'incidents'],
    ['Contained incidents', count(incidents.data, (i) => i.status === 'contained'), 'status-contained', 'incidents'],
  ];

  return (
    <>
      <p className="origin">
        Backend: {health.loading ? 'checking…' : health.error
          ? <span className="error">unreachable. {health.error.message}</span>
          : <span>{Object.values((health.data ?? {}) as object).join(' · ')}</span>}
      </p>
      <div className="stats">
        {stats.map(([label, value, tone, page]) => (
          <button key={label} className={`stat ${tone}`} onClick={() => go(page)}>
            {/* A dash, never zero, when the source could not be loaded. */}
            <b>{value ?? '—'}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="grid2">
        <Card title="Latest incidents" mock="incidents">
          <State res={incidents} empty={(d) => !d.length} emptyText="No incidents recorded.">
            {(d) => (
              <table>
                <thead><tr><th>Incident</th><th>Severity</th><th>Status</th><th>Source</th></tr></thead>
                <tbody>
                  {[...d].sort(byNewest((i) => i.updated_at ?? i.created_at)).slice(0, 6).map((i) => (
                    <tr key={i.id}>
                      <td><button className="link" onClick={() => go('incidents', { id: i.id })}>{i.id}</button><br />{i.title}</td>
                      <td><Badge kind="sev" value={i.severity} /></td>
                      <td><Badge kind="status" value={i.status} /></td>
                      <td><DeviceLink id={i.source_device_id} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </State>
        </Card>

        <Card title="Alert severity distribution" mock="alerts">
          <State res={alerts} empty={(d) => !d.length} emptyText="No alert severity data available.">
            {(items) => {
              const levels = [
                { name: 'Critical', key: 'critical', tone: 'critical' },
                { name: 'High', key: 'high', tone: 'high' },
                { name: 'Medium', key: 'medium', tone: 'medium' },
                { name: 'Low', key: 'low', tone: 'low' },
              ];
              const max = Math.max(1, ...levels.map((level) => items.filter((a) => a.severity === level.key).length));
              return <div className="severity-chart">{levels.map((level) => {
                const value = items.filter((a) => a.severity === level.key).length;
                return <div className="severity-row" key={level.key}><span>{level.name}</span><div className="severity-track"><div className={`severity-fill ${level.tone}`} style={{ width: `${(value / max) * 100}%` }} /></div><b>{value}</b></div>;
              })}</div>;
            }}
          </State>
        </Card>

        <Card title="Recent security events" mock="events">
          <State res={events} empty={(d) => !d.length} emptyText="No events recorded.">
            {(d) => (
              <table>
                <thead><tr><th>Time</th><th>Source</th><th>Event</th></tr></thead>
                <tbody>
                  {[...d].sort(byNewest((e) => e.timestamp)).slice(0, 8).map((e) => (
                    <tr key={e.id}>
                      <td>{fmtTime(e.timestamp) ?? '—'}</td>
                      <td><DeviceLink id={e.source_device_id} /></td>
                      <td>{e.description ?? e.event_type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </State>
        </Card>

        <Card title="Network overview" mock="graph" extra={<button onClick={() => go('network')}>Open graph</button>}>
          <State res={graph} empty={(g) => !g.nodes.length} emptyText="No devices in the graph yet.">
            {(g) => {
              const tally = (values: string[]) =>
                Object.entries(values.reduce<Record<string, number>>((m, v) => ({ ...m, [v]: (m[v] ?? 0) + 1 }), {}));
              return (
                <>
                  <h3>Devices by status</h3>
                  <p>{tally(g.nodes.map((n) => n.status ?? 'unknown')).map(([k, v]) => <span key={k} className={`badge status-${k}`}>{k}: {v}</span>)}</p>
                  <h3>Devices by type</h3>
                  <p>{tally(g.nodes.map((n) => n.type ?? 'unknown')).map(([k, v]) => <span key={k} className="badge">{k}: {v}</span>)}</p>
                  <h3>Connections</h3>
                  <p>{tally(g.edges.map((e) => e.basis)).map(([k, v]) => <span key={k} className="badge">{k}: {v}</span>)}</p>
                </>
              );
            }}
          </State>
        </Card>

        <Card title="AI anomaly alerts" mock="alerts">
          <State res={anomalies} empty={(d) => !d.length} emptyText="No anomaly alerts recorded.">
            {(d) => (
              <ul>
                {d.slice(0, 8).map((a) => (
                  <li key={a.id}><Badge kind="sev" value={a.severity} /> {a.title ?? a.id} <button className="link" onClick={() => go('evidence', { alert: a.id })}>evidence</button></li>
                ))}
              </ul>
            )}
          </State>
        </Card>

        <Card title="Submit an event">
          <ApiForm path="/api/events" label="Submit event" onDone={refresh} />
        </Card>

        <Card title="Latest alerts" mock="alerts">
          <State res={alerts} empty={(d) => !d.length} emptyText="No alerts recorded.">
            {(d) => (
              <ul>
                {[...d].sort(byNewest((a) => a.timestamp)).slice(0, 8).map((a) => (
                  <li key={a.id}><Badge kind="sev" value={a.severity} /> {a.title ?? a.id} · <DeviceLink id={a.device_id} /> <small>{fmtTime(a.timestamp)}</small></li>
                ))}
              </ul>
            )}
          </State>
        </Card>
      </div>
    </>
  );
}
