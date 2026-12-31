import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toConfidence, toEdge, toEvidence, toIncident, list } from '../src/api/adapters';
import { describePath, findPaths, reachable } from '../src/lib/graph';
import { describeError } from '../src/api/client';
import type { Edge } from '../src/types';

const e = (source: string, target: string, basis: Edge['basis'] = 'observed'): Edge => ({ id: source + target, source, target, basis });
const edges = [e('A', 'B'), e('B', 'C'), e('C', 'A'), e('A', 'D', 'inferred')];

test('reachability follows direction and survives cycles', () => {
  assert.deepEqual([...reachable('A', edges)], [['B', 1], ['D', 1], ['C', 2]]);
  assert.equal(reachable('D', edges).size, 0);
  assert.equal(reachable('D', edges, true).size, 3);
});

test('paths are loop-free and marked when a hop was not observed', () => {
  const { paths, truncated } = findPaths('A', edges);
  assert.deepEqual(paths.map((p) => p.device_ids.join('')), ['AB', 'AD', 'ABC']);
  assert.deepEqual(paths.map((p) => p.basis), ['observed', 'includes-inferred', 'observed']);
  assert.equal(truncated, false);
});

test('limits are reported', () => {
  assert.equal(findPaths('A', edges, { maxPaths: 1 }).truncated, true);
  assert.equal(findPaths('A', edges, { maxDepth: 1 }).truncated, true);
});

test('a backend hop without a recorded edge has no edge attached', () => {
  assert.equal(describePath(['A', 'C'], edges)[0].edge, undefined);
});

test('an edge is never assumed to be observed', () => {
  assert.equal(toEdge({ source: 'A', target: 'B' }, 0).basis, 'unstated');
  assert.equal(toEdge({ source: 'A', target: 'B', observed: true }, 0).basis, 'observed');
});

test('missing and empty evidence fields stay distinct', () => {
  const ev = toEvidence({ id: 'x', description: '', detection_rule: null });
  assert.equal(ev.description, '');
  assert.equal(ev.detection_rule, undefined);
});

test('a numeric confidence gets no invented level or scale', () => {
  const c = toConfidence(0.9)!;
  assert.equal(c.score, 0.9);
  assert.equal(c.level, undefined);
  assert.equal(c.scale, undefined);
  assert.equal(toConfidence(undefined), undefined);
});

test('envelopes are accepted and bad shapes rejected', () => {
  assert.equal(list({ items: [{}] }, 'devices').length, 1);
  assert.throws(() => list({ error: 'nope' }, 'devices'));
});

test('incident times are read as UTC and UNKNOWN is not a device', () => {
  const i = toIncident({ id: 'INC-1', created_at: '2026-12-31T10:00:00.000001', source_device_id: 'UNKNOWN', device_ids: ['UNKNOWN'] });
  assert.equal(i.created_at, '2026-12-31T10:00:00.000001Z');
  assert.equal(i.source_device_id, undefined);
  assert.deepEqual(i.device_ids, []);
});

test('validation errors become sentences, not objects', () => {
  assert.equal(describeError([{ loc: ['body', 'analyst'], msg: 'too short' }]), 'analyst: too short');
});
