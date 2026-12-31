import { useMemo } from 'react';
import { ApiForm } from '../components/ApiForm';
import NetworkCanvas from '../components/NetworkCanvas';
import { Card, State } from '../components/ui';
import { isActive, useData } from '../data';

export default function Network() {
  const { graph, graphFromEvents, devices: inventory, deviceMap, incidents, alerts, openDevice, refresh } = useData();

  // Rebuild only when data changes, so dragging stays smooth.
  const signature = JSON.stringify([graph.data, [...deviceMap.values()]]);
  const devices = useMemo(() => (graph.data?.nodes ?? []).map((n) => deviceMap.get(n.id) ?? n), [signature]);
  const activeKey = [
    ...(incidents.data ?? []).filter(isActive).flatMap((i) => [...i.device_ids, i.source_device_id ?? '']),
    ...(alerts.data ?? []).map((a) => a.device_id ?? ''),
  ].join();
  const incidentIds = useMemo(() => new Set(activeKey.split(',').filter(Boolean)), [activeKey]);

  return (
    <>
    <Card title="Network graph" mock="graph" extra={<small>Click a device for details</small>}>
      {graphFromEvents && <p className="origin">No graph endpoint: built from registered devices and stored events that name a source and destination.</p>}
      <State res={graph} empty={(g) => !g.nodes.length} emptyText="The backend has no devices in the graph yet.">
        {(g) => <NetworkCanvas devices={devices} edges={g.edges} incidentIds={incidentIds} onSelect={openDevice} />}
      </State>
    </Card>
    <div className="grid2">
      <Card title="Registered devices" mock="devices">
        <State res={inventory} empty={(d) => !d.length} emptyText="No devices registered.">
          {(d) => (
            <table>
              <thead><tr><th>Device</th><th>IP</th><th>Type</th><th>Criticality</th></tr></thead>
              <tbody>
                {d.map((x) => (
                  <tr key={x.id}>
                    <td><button className="link" onClick={() => openDevice(x.id)}>{x.name ?? x.id}</button></td>
                    <td>{x.ip ?? '—'}</td>
                    <td>{x.type ?? '—'}</td>
                    <td>{x.criticality ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </State>
      </Card>
      <Card title="Register a device">
        <ApiForm path="/api/devices" label="Register device" onDone={refresh} />
      </Card>
    </div>
    </>
  );
}
