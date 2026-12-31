// Attack paths and blast radius share the source picker and backend lookup.
import { useMemo, useState } from 'react';
import { api, isMock } from '../api/client';
import { DevDetails, Tile } from '../components/kit';
import NetworkCanvas from '../components/NetworkCanvas';
import { Badge, Card, DeviceLink, State } from '../components/ui';
import { incidentsFor, isActive, useData } from '../data';
import { describePath, findPaths, reachable } from '../lib/graph';
import { go, useResource } from '../lib/hooks';
import type { Device, Edge, Graph } from '../types';

const NO_INCIDENTS = new Set<string>();

const isImportant = (d?: Device) => !!d?.important || d?.type === 'database' || d?.type === 'server';
const critTone = (d?: Device) => (d?.important ? 'high' : d?.criticality);

function useSource(page: string, params: URLSearchParams) {
  const { deviceMap, incidents, graph, alerts } = useData();
  const fallback =
    incidents.data?.find(isActive)?.source_device_id ??
    graph.data?.nodes.find((n) => deviceMap.get(n.id)?.status === 'suspicious')?.id ??
    alerts.data?.find((a) => a.device_id && deviceMap.has(a.device_id))?.device_id;
  const source = params.get('source') ?? fallback;
  const incident = incidentsFor(incidents.data ?? [], source ?? '').find(
    (i) => isActive(i) && i.source_device_id === source,
  );
  const analysis = useResource(incident ? `analysis:${incident.id}` : null, () => api.analysis(incident!.id));

  const picker = (
    <label>
      Source device{' '}
      <select value={source ?? ''} onChange={(e) => go(page, { source: e.target.value })}>
        <option value="" disabled>Select a device</option>
        {[...deviceMap.values()].map((d) => (
          <option key={d.id} value={d.id}>{d.name ?? d.id} ({d.status ?? 'status unknown'})</option>
        ))}
      </select>
    </label>
  );
  return { source, incident, analysis, picker };
}

function Exposed({ graph, source, ids, highlight, both }: {
  graph: Graph; source: string; ids: string[]; highlight?: string[]; both: boolean;
}) {
  const { deviceMap, openDevice } = useData();
  const key = JSON.stringify([source, ids, both, graph, [...deviceMap.values()]]);
  const view = useMemo(() => {
    const keep = new Set([source, ...ids]);
    const edges: Edge[] = graph.edges.filter((e) => keep.has(e.source) && keep.has(e.target));
    const depth = reachable(source, edges, both);
    depth.set(source, 0);
    // Backend-listed devices with no recorded route go in the last column.
    const far = Math.max(...depth.values()) + 1;
    for (const id of ids) if (!depth.has(id)) depth.set(id, far);
    const devices = [...keep].map((id) => deviceMap.get(id) ?? { id });
    return { devices, edges, depth };
  }, [key]);
  return (
    <NetworkCanvas devices={view.devices} edges={view.edges} depth={view.depth} sourceId={source}
      highlight={highlight} incidentIds={NO_INCIDENTS} onSelect={openDevice} />
  );
}

/** The backend's own reachability answer for this source, shown beside the interactive map. */
function BackendIntel({ kind, source }: { kind: 'attack-paths' | 'blast-radius'; source: string }) {
  const res = useResource(`${kind}:${source}`, () => api.network(kind, source));
  return (
    <Card title={`Backend network intelligence (recorded direction, up to ${kind === 'attack-paths' ? 5 : 12} hops)`}>
      <State res={res}>
        {(d) => (
          <>
            <div className="tiles">
              <Tile title="Reachable devices" value={d.reachable_count} />
              {d.paths && <Tile title="Paths to critical assets" value={d.paths.length} />}
              {d.critical_device_count !== undefined && <Tile title="Critical devices" value={d.critical_device_count} tone={d.critical_device_count ? 'bad' : ''} />}
              {d.exposed_device_types && <Tile title="Exposed device types" value={d.exposed_device_types.join(', ') || 'None'} />}
            </div>
            <ul className="readable-list">{d.paths?.map((p: any) => <li key={p.id}>{p.device_ids.map((id: string, i: number) => <span key={id}>{i > 0 && ' → '}<DeviceLink id={id} /></span>)}</li>)}</ul>
            <p className="origin">{d.note}</p>
            <DevDetails data={d} />
          </>
        )}
      </State>
    </Card>
  );
}

const Direction = ({ both, set }: { both: boolean; set: (v: boolean) => void }) => (
  <label><input type="checkbox" checked={both} onChange={(e) => set(e.target.checked)} /> Treat connections as two-way</label>
);

export function AttackPaths({ params }: { params: URLSearchParams }) {
  const { graph, deviceMap } = useData();
  const { source, analysis, picker, incident } = useSource('paths', params);
  const [selected, setSelected] = useState<string>();
  const [both, setBoth] = useState(false);

  return (
    <>
      <div className="notice">
        <b>POTENTIAL EXPOSURE – NOT CONFIRMED ATTACK PROPAGATION.</b> Routes show where recorded connections could lead, not what an attacker did or will do.
      </div>
      <div className="toolbar">{picker}<Direction both={both} set={setBoth} /></div>
      {source && !isMock('graph') && <BackendIntel kind="attack-paths" source={source} />}
      <State res={graph} empty={(g) => !g.nodes.length} emptyText="No network data yet.">
        {(g) => {
          if (!source) return <p className="state">No suspicious device or active incident. Pick a source device to explore.</p>;
          const fromBackend = both ? undefined : analysis.data?.attack_paths?.filter((p) => p.device_ids[0] === source && p.device_ids.length > 1);
          const local = findPaths(source, g.edges, { bothDirections: both });
          const paths = fromBackend?.length
            ? fromBackend.map((p) => {
                const hops = describePath(p.device_ids, g.edges);
                return { key: p.id, ids: p.device_ids, hops, observed: hops.every((h) => h.edge?.basis === 'observed'), note: p.note };
              })
            : local.paths.map((p) => ({
                key: p.device_ids.join('>'),
                ids: p.device_ids,
                hops: p.edges.map((edge, i) => ({ from: p.device_ids[i], to: p.device_ids[i + 1], edge })),
                observed: p.basis === 'observed',
                note: undefined as string | undefined,
              }));
          // Paths ending at important assets first, then shortest.
          paths.sort((a, b) =>
            Number(isImportant(deviceMap.get(b.ids.at(-1)!))) - Number(isImportant(deviceMap.get(a.ids.at(-1)!))) || a.ids.length - b.ids.length);
          const active = paths.find((p) => p.key === selected) ?? paths[0];
          if (!active) return <p className="state">No onward connections are recorded from this device.</p>;
          const ids = [...new Set(paths.flatMap((p) => p.ids))].filter((id) => id !== source);

          return (
            <>
              <p className="origin">
                {fromBackend?.length ? `Paths supplied by backend analysis of ${incident?.id}.` : 'Calculated in the browser from recorded connections (up to 5 hops).'}
                {!fromBackend?.length && local.truncated && ' List truncated; more routes exist.'}
              </p>
              <Card title="Route map" mock="graph">
                <Exposed graph={g} source={source} ids={ids} highlight={active.ids} both={both} />
              </Card>
              <div className="grid2">
                <Card title={`Potential paths (${paths.length})`}>
                  <div className="list">
                    {paths.map((p) => (
                      <button key={p.key} className={p.key === active.key ? 'on' : ''} onClick={() => setSelected(p.key)}>
                        {p.ids.map((id) => deviceMap.get(id)?.name ?? id).join(' → ')}
                        <span className={`tag ${p.observed ? 'observed' : 'inferred'}`}>{p.observed ? 'all hops observed' : 'includes potential hop'}</span>
                        {isImportant(deviceMap.get(p.ids.at(-1)!)) && <span className="tag important">important asset</span>}
                      </button>
                    ))}
                  </div>
                </Card>
                <Card title="Selected path">
                  {active.note && <p>{active.note}</p>}
                  <table>
                    <thead><tr><th>Hop</th><th>From</th><th>To</th><th>Relationship</th></tr></thead>
                    <tbody>
                      {active.hops.map((h, i) => (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td><DeviceLink id={h.from} /></td>
                          <td><DeviceLink id={h.to} /> <span className={`badge sev-${critTone(deviceMap.get(h.to))}`}>criticality {deviceMap.get(h.to)?.criticality ?? 'not provided'}</span></td>
                          <td>
                            {h.edge
                              ? `${h.edge.basis === 'observed' ? 'Observed' : h.edge.basis === 'inferred' ? 'Inferred (potential)' : 'Basis not stated'} ${[h.edge.protocol, h.edge.port].filter(Boolean).join('/')}${h.edge.count !== undefined ? ` · ${h.edge.count} connections` : ''}`
                              : both ? 'Recorded in the opposite direction, or not recorded' : 'No recorded connection (backend-supplied hop)'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            </>
          );
        }}
      </State>
    </>
  );
}

export function BlastRadius({ params }: { params: URLSearchParams }) {
  const { graph, deviceMap } = useData();
  const { source, analysis, picker, incident } = useSource('blast', params);
  const [both, setBoth] = useState(false);

  return (
    <>
      <div className="notice">
        <b>ESTIMATED EXPOSURE – NOT CONFIRMED DAMAGE.</b> Shows what could be reached if the source device were compromised.
      </div>
      <div className="toolbar">{picker}<Direction both={both} set={setBoth} /></div>
      {source && !isMock('graph') && <BackendIntel kind="blast-radius" source={source} />}
      <State res={graph} empty={(g) => !g.nodes.length} emptyText="No network data yet.">
        {(g) => {
          if (!source) return <p className="state">No suspicious device or active incident. Pick a source device to explore.</p>;
          const supplied = both ? undefined : analysis.data?.blast_radius;
          const backend = supplied && (supplied.source_device_id ?? source) === source ? supplied : undefined;
          const depth = reachable(source, g.edges, both);
          const ids = backend?.reachable_device_ids ?? [...depth.keys()];
          const assets = ids.map((id) => deviceMap.get(id) ?? { id });
          const affected = g.edges.filter((e) => [source, ...ids].includes(e.source) && ids.includes(e.target));
          const critical = assets.filter((d) => (d as Device).important);

          return (
            <>
              <p className="origin">
                {backend ? `Reachability supplied by backend analysis of ${incident?.id}. ${backend.note ?? ''}` : 'Calculated in the browser: every device linked by recorded connections, including potential ones. Containment rules are not modelled.'}
              </p>
              <div className="stats">
                <div className="stat"><b><DeviceLink id={source} /></b><span>Source device</span></div>
                <div className="stat"><b>{ids.length}</b><span>Potentially reachable</span></div>
                <div className="stat"><b>{assets.filter((d) => (d as Device).type === 'server').length}</b><span>Reachable servers</span></div>
                <div className="stat"><b>{assets.filter((d) => (d as Device).type === 'database').length}</b><span>Reachable databases</span></div>
                <div className="stat sev-critical"><b>{critical.length}</b><span>High / critical systems</span></div>
                <div className="stat"><b>{assets.filter((d) => !(d as Device).criticality).length}</b><span>Criticality unknown</span></div>
              </div>
              {ids.length === 0 ? <p className="state">No onward connections are recorded from this device.</p> : (
                <>
                  <Card title="Exposure map" mock="graph">
                    <Exposed graph={g} source={source} ids={ids} both={both} />
                  </Card>
                  <div className="grid2">
                    <Card title="Potentially exposed assets">
                      <table>
                        <thead><tr><th>Device</th><th>Type</th><th>Importance</th><th>Hops</th></tr></thead>
                        <tbody>
                          {[...assets].sort((a, b) => (depth.get(a.id) ?? 99) - (depth.get(b.id) ?? 99)).map((d) => (
                            <tr key={d.id}>
                              <td><DeviceLink id={d.id} /></td>
                              <td>{(d as Device).type ?? 'unknown'}</td>
                              <td><span className={`badge sev-${critTone(d as Device)}`}>{(d as Device).criticality ?? 'not provided'}</span></td>
                              <td>{depth.get(d.id) ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Card>
                    <Card title={`Affected relationships (${affected.length})`}>
                      <ul>
                        {affected.map((e) => (
                          <li key={e.id}>
                            <DeviceLink id={e.source} /> → <DeviceLink id={e.target} /> {[e.protocol, e.port].filter(Boolean).join('/')}
                            <span className={`tag ${e.basis}`}>{e.basis === 'inferred' ? 'potential' : e.basis}</span>
                          </li>
                        ))}
                      </ul>
                    </Card>
                  </div>
                </>
              )}
            </>
          );
        }}
      </State>
    </>
  );
}
