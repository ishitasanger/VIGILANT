// Transparent graph reachability, used only when the backend supplies no paths
// or blast radius. It describes POTENTIAL exposure along recorded connections,
// not attack propagation, and it does not score risk.
import type { Edge } from '../types';

export interface Path {
  device_ids: string[];
  edges: Edge[];
  /** 'observed' only if every hop was observed. */
  basis: 'observed' | 'includes-inferred';
}

export interface Options {
  maxDepth?: number;
  maxPaths?: number;
  bothDirections?: boolean;
}

function neighbours(edges: Edge[], bothDirections: boolean) {
  const out = new Map<string, Map<string, Edge>>();
  const add = (from: string, to: string, e: Edge) => {
    const m = out.get(from) ?? new Map<string, Edge>();
    // Parallel edges: keep an observed one if there is any.
    if (!m.has(to) || e.basis === 'observed') m.set(to, e);
    out.set(from, m);
  };
  for (const e of edges) {
    add(e.source, e.target, e);
    if (bothDirections) add(e.target, e.source, e);
  }
  return out;
}

/** Devices reachable from `source` (excluding it), with minimum hop count. */
export function reachable(source: string, edges: Edge[], bothDirections = false): Map<string, number> {
  const next = neighbours(edges, bothDirections);
  const depth = new Map<string, number>([[source, 0]]);
  const queue = [source];
  for (let i = 0; i < queue.length; i++) {
    for (const to of next.get(queue[i])?.keys() ?? []) {
      if (!depth.has(to)) {
        depth.set(to, depth.get(queue[i])! + 1);
        queue.push(to);
      }
    }
  }
  depth.delete(source);
  return depth;
}

/** Simple (loop-free) paths from `source`, shortest first. */
export function findPaths(source: string, edges: Edge[], opts: Options = {}) {
  const { maxDepth = 5, maxPaths = 100, bothDirections = false } = opts;
  const next = neighbours(edges, bothDirections);
  const paths: Path[] = [];
  let truncated = false;
  const queue: { ids: string[]; hops: Edge[] }[] = [{ ids: [source], hops: [] }];
  for (let i = 0; i < queue.length && !truncated; i++) {
    const { ids, hops } = queue[i];
    for (const [to, edge] of next.get(ids[ids.length - 1]) ?? []) {
      if (ids.includes(to)) continue;
      if (hops.length >= maxDepth || paths.length >= maxPaths) {
        truncated = true;
        break;
      }
      const item = { ids: [...ids, to], hops: [...hops, edge] };
      queue.push(item);
      paths.push({
        device_ids: item.ids,
        edges: item.hops,
        basis: item.hops.every((h) => h.basis === 'observed') ? 'observed' : 'includes-inferred',
      });
    }
  }
  return { paths, truncated };
}

/** Attaches recorded edges to a path supplied by the backend. */
export function describePath(ids: string[], edges: Edge[]) {
  return ids.slice(1).map((to, i) => {
    const hop = edges.filter((e) => e.source === ids[i] && e.target === to);
    return { from: ids[i], to, edge: hop.find((e) => e.basis === 'observed') ?? hop[0] };
  });
}
