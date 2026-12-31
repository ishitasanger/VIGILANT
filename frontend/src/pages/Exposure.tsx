
import { useMemo, useState } from 'react';
import { api, isMock } from '../api/client';
import { DevDetails, Tile } from '../components/kit';
import NetworkCanvas from '../components/NetworkCanvas';
import { Card, DeviceLink, State } from '../components/ui';
import { isActive, useData } from '../data';
import { describePath, findPaths, reachable } from '../lib/graph';
import { go, useResource, type Loaded } from '../lib/hooks';
import type { Device, Edge, Graph } from '../types';

const NO_INCIDENTS = new Set<string>();

type PathView = {
  key: string;
  ids: string[];
  hops: any[];
  observed: boolean;
  note: string | undefined;
};

const isImportant = (d?: Device) =>
  !!d?.important || d?.type === 'database' || d?.type === 'server';

const critTone = (d?: Device) => (d?.important ? 'high' : d?.criticality);

function useSource(page: string, params: URLSearchParams) {
  const { deviceMap, incidents, graph, alerts } = useData();

  const fallback =
    incidents.data?.find(isActive)?.source_device_id ??
    graph.data?.nodes.find(
      (n) => deviceMap.get(n.id)?.status === 'suspicious'
    )?.id ??
    alerts.data?.find(
      (a) => a.device_id && deviceMap.has(a.device_id)
    )?.device_id;

  const source = params.get('source') ?? fallback;

  const picker = (
    <label>
      Source device{' '}
      <select
        value={source ?? ''}
        onChange={(e) => go(page, { source: e.target.value })}
      >
        <option value="" disabled>Select a device</option>
        {[...deviceMap.values()].map((d) => (
          <option key={d.id} value={d.id}>
            {d.name ?? d.id} ({d.status ?? 'status unknown'})
          </option>
        ))}
      </select>
    </label>
  );

  return { source, picker };
}

function Exposed({
  graph,
  source,
  ids,
  highlight,
  both,
}: {
  graph: Graph;
  source: string;
  ids: string[];
  highlight?: string[];
  both: boolean;
}) {
  const { deviceMap, openDevice } = useData();

  const key = JSON.stringify([
    source,
    ids,
    both,
    graph,
    [...deviceMap.values()],
  ]);

  const view = useMemo(() => {
    const keep = new Set([source, ...ids]);

    const edges: Edge[] = graph.edges.filter(
      (e) => keep.has(e.source) && keep.has(e.target)
    );

    const depth = reachable(source, edges, both);
    depth.set(source, 0);

    const far = Math.max(0, ...depth.values()) + 1;

    for (const id of ids) {
      if (!depth.has(id)) depth.set(id, far);
    }

    const devices = [...keep].map(
      (id) => deviceMap.get(id) ?? { id }
    );

    return { devices, edges, depth };
  }, [key]);

  return (
    <NetworkCanvas
      devices={view.devices}
      edges={view.edges}
      depth={view.depth}
      sourceId={source}
      highlight={highlight}
      incidentIds={NO_INCIDENTS}
      onSelect={openDevice}
    />
  );
}

function BackendIntel({
  kind,
  res,
}: {
  kind: 'attack-paths' | 'blast-radius';
  res: Loaded<any>;
}) {
  return (
    <Card
      title={`Backend network intelligence (recorded direction, up to ${
        kind === 'attack-paths' ? 5 : 12
      } hops)`}
    >
      <State res={res}>
        {(d) => (
          <>
            <div className="tiles">
              <Tile title="Reachable devices" value={d.reachable_count} />

              {d.paths && (
                <Tile
                  title="Paths to critical assets"
                  value={d.paths.length}
                />
              )}

              {d.critical_device_count !== undefined && (
                <Tile
                  title="Critical devices"
                  value={d.critical_device_count}
                  tone={d.critical_device_count ? 'bad' : ''}
                />
              )}

              {d.exposed_device_types && (
                <Tile
                  title="Exposed device types"
                  value={d.exposed_device_types.join(', ') || 'None'}
                />
              )}
            </div>

            <ul className="readable-list">
              {d.paths?.map((p: any) => (
                <li key={p.id}>
                  {p.device_ids.map((id: string, i: number) => (
                    <span key={`${p.id}-${id}-${i}`}>
                      {i > 0 && ' → '}
                      <DeviceLink id={id} />
                    </span>
                  ))}
                </li>
              ))}
            </ul>

            <p className="origin">{d.note}</p>
            <DevDetails data={d} />
          </>
        )}
      </State>
    </Card>
  );
}

const Direction = ({
  both,
  set,
}: {
  both: boolean;
  set: (v: boolean) => void;
}) => (
  <label>
    <input
      type="checkbox"
      checked={both}
      onChange={(e) => set(e.target.checked)}
    />
    {' '}Treat connections as two-way
  </label>
);

export function AttackPaths({ params }: { params: URLSearchParams }) {
  const { graph, deviceMap } = useData();
  const { source, picker } = useSource('paths', params);

  const [selected, setSelected] = useState<string>();
  const [both, setBoth] = useState(false);

  const network = useResource(
    source && !isMock('graph') ? `attack-paths:${source}` : null,
    () => api.network('attack-paths', source!)
  );

  return (
    <>
      <div className="notice">
        <b>POTENTIAL EXPOSURE – NOT CONFIRMED ATTACK PROPAGATION.</b>
        {' '}Routes show where recorded connections could lead, not what an attacker did or will do.
      </div>

      <div className="toolbar">
        {picker}
        <Direction both={both} set={setBoth} />
      </div>

      {source && !isMock('graph') && (
        <BackendIntel kind="attack-paths" res={network} />
      )}

      <State
        res={graph}
        empty={(g) => !g.nodes.length}
        emptyText="No network data yet."
      >
        {(g) => {
          if (!source) {
            return (
              <p className="state">
                No suspicious device or active incident. Pick a source device to explore.
              </p>
            );
          }

          const fromBackend = both
            ? undefined
            : network.data?.paths?.filter(
                (p: any) =>
                  p.device_ids[0] ===
                    (network.data?.source_device_id ?? source) &&
                  p.device_ids.length > 1
              );

          const local = findPaths(source, g.edges, {
            bothDirections: both,
          });

          const paths: PathView[] = fromBackend?.length
            ? fromBackend.map((p: any): PathView => {
                const hops = describePath(p.device_ids, g.edges);

                return {
                  key: p.id,
                  ids: p.device_ids,
                  hops,
                  observed: hops.every(
                    (h: any) => h.edge?.basis === 'observed'
                  ),
                  note: p.note,
                };
              })
            : local.paths.map((p): PathView => ({
                key: p.device_ids.join('>'),
                ids: p.device_ids,
                hops: p.edges.map((edge, i) => ({
                  from: p.device_ids[i],
                  to: p.device_ids[i + 1],
                  edge,
                })),
                observed: p.basis === 'observed',
                note: undefined,
              }));

          paths.sort((a: PathView, b: PathView) => {
            const aLastId = a.ids[a.ids.length - 1];
            const bLastId = b.ids[b.ids.length - 1];

            return (
              Number(isImportant(deviceMap.get(bLastId))) -
                Number(isImportant(deviceMap.get(aLastId))) ||
              a.ids.length - b.ids.length
            );
          });

          const active =
            paths.find((p) => p.key === selected) ?? paths[0];

          if (!active) {
            return (
              <p className="state">
                No onward connections are recorded from this device.
              </p>
            );
          }

          const ids = [
            ...new Set(paths.flatMap((p) => p.ids)),
          ].filter((id) => id !== source);

          return (
            <>
              <p className="origin">
                {fromBackend?.length
                  ? `Paths supplied by live backend network analysis for ${source}.`
                  : 'Calculated in the browser from recorded connections (up to 5 hops).'}

                {!fromBackend?.length &&
                  local.truncated &&
                  ' List truncated; more routes exist.'}
              </p>

              <Card title="Route map" mock="graph">
                <Exposed
                  graph={g}
                  source={source}
                  ids={ids}
                  highlight={active.ids}
                  both={both}
                />
              </Card>

              <div className="grid2">
                <Card title={`Potential paths (${paths.length})`}>
                  <div className="list">
                    {paths.map((p) => (
                      <button
                        key={p.key}
                        className={p.key === active.key ? 'on' : ''}
                        onClick={() => setSelected(p.key)}
                      >
                        {p.ids
                          .map((id) => deviceMap.get(id)?.name ?? id)
                          .join(' → ')}

                        <span className={`tag ${p.observed ? 'observed' : 'inferred'}`}>
                          {p.observed
                            ? 'all hops observed'
                            : 'includes potential hop'}
                        </span>

                        {isImportant(
                          deviceMap.get(p.ids[p.ids.length - 1])
                        ) && (
                          <span className="tag important">
                            important asset
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </Card>

                <Card title="Selected path">
                  {active.note && <p>{active.note}</p>}

                  <table>
                    <thead>
                      <tr>
                        <th>Hop</th>
                        <th>From</th>
                        <th>To</th>
                        <th>Relationship</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.hops.map((h: any, i: number) => (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td><DeviceLink id={h.from} /></td>
                          <td>
                            <DeviceLink id={h.to} />{' '}
                            <span className={`badge sev-${critTone(deviceMap.get(h.to))}`}>
                              criticality{' '}
                              {deviceMap.get(h.to)?.criticality ?? 'not provided'}
                            </span>
                          </td>
                          <td>
                            {h.edge
                              ? `${
                                  h.edge.basis === 'observed'
                                    ? 'Observed'
                                    : h.edge.basis === 'inferred'
                                      ? 'Inferred (potential)'
                                      : 'Basis not stated'
                                } ${[h.edge.protocol, h.edge.port]
                                  .filter(Boolean)
                                  .join('/')}${
                                  h.edge.count !== undefined
                                    ? ` · ${h.edge.count} connections`
                                    : ''
                                }`
                              : both
                                ? 'Recorded in the opposite direction, or not recorded'
                                : 'No recorded connection (backend-supplied hop)'}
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
  const { source, picker } = useSource('blast', params);

  const [both, setBoth] = useState(false);

  const network = useResource(
    source && !isMock('graph') ? `blast-radius:${source}` : null,
    () => api.network('blast-radius', source!)
  );

  return (
    <>
      <div className="notice">
        <b>ESTIMATED EXPOSURE – NOT CONFIRMED DAMAGE.</b>
        {' '}Shows what could be reached if the source device were compromised.
      </div>

      <div className="toolbar">
        {picker}
        <Direction both={both} set={setBoth} />
      </div>

      {source && !isMock('graph') && (
        <BackendIntel kind="blast-radius" res={network} />
      )}

      <State
        res={graph}
        empty={(g) => !g.nodes.length}
        emptyText="No network data yet."
      >
        {(g) => {
          if (!source) {
            return (
              <p className="state">
                No suspicious device or active incident. Pick a source device to explore.
              </p>
            );
          }

          const backend =
            !both &&
            network.data &&
            (network.data.source_device_id ?? source) === source
              ? network.data
              : undefined;

          const depth = reachable(source, g.edges, both);

          const ids: string[] =
            backend?.reachable_device_ids ?? [...depth.keys()];

          const assets = ids.map(
            (id) => deviceMap.get(id) ?? { id }
          );

          const affected = g.edges.filter(
            (e) =>
              [source, ...ids].includes(e.source) &&
              ids.includes(e.target)
          );

          const critical = assets.filter(
            (d) => (d as Device).important
          );

          return (
            <>
              <p className="origin">
                {backend
                  ? `Reachability supplied by live backend network analysis. ${backend.note ?? ''}`
                  : 'Calculated in the browser: every device linked by recorded connections, including potential ones. Containment rules are not modelled.'}
              </p>

              <div className="stats">
                <div className="stat">
                  <b><DeviceLink id={source} /></b>
                  <span>Source device</span>
                </div>

                <div className="stat">
                  <b>{ids.length}</b>
                  <span>Potentially reachable</span>
                </div>

                <div className="stat">
                  <b>{assets.filter((d) => (d as Device).type === 'server').length}</b>
                  <span>Reachable servers</span>
                </div>

                <div className="stat">
                  <b>{assets.filter((d) => (d as Device).type === 'database').length}</b>
                  <span>Reachable databases</span>
                </div>

                <div className="stat sev-critical">
                  <b>{critical.length}</b>
                  <span>High / critical systems</span>
                </div>

                <div className="stat">
                  <b>{assets.filter((d) => !(d as Device).criticality).length}</b>
                  <span>Criticality unknown</span>
                </div>
              </div>

              {ids.length === 0 ? (
                <p className="state">
                  No onward connections are recorded from this device.
                </p>
              ) : (
                <>
                  <Card title="Exposure map" mock="graph">
                    <Exposed
                      graph={g}
                      source={source}
                      ids={ids}
                      both={both}
                    />
                  </Card>

                  <div className="grid2">
                    <Card title="Potentially exposed assets">
                      <table>
                        <thead>
                          <tr>
                            <th>Device</th>
                            <th>Type</th>
                            <th>Importance</th>
                            <th>Hops</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...assets]
                            .sort(
                              (a: { id: string }, b: { id: string }) =>
                                (depth.get(a.id) ?? 99) -
                                (depth.get(b.id) ?? 99)
                            )
                            .map((d) => (
                              <tr key={d.id}>
                                <td><DeviceLink id={d.id} /></td>
                                <td>{(d as Device).type ?? 'unknown'}</td>
                                <td>
                                  <span className={`badge sev-${critTone(d as Device)}`}>
                                    {(d as Device).criticality ?? 'not provided'}
                                  </span>
                                </td>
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
                            <DeviceLink id={e.source} /> →{' '}
                            <DeviceLink id={e.target} />{' '}
                            {[e.protocol, e.port].filter(Boolean).join('/')}
                            <span className={`tag ${e.basis}`}>
                              {e.basis === 'inferred' ? 'potential' : e.basis}
                            </span>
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
