import test from 'node:test';
import assert from 'node:assert/strict';
import { domains, allNodes, levels } from '../src/data.js';
import { SCHEMA, STORAGE_KEY, emptyProgress, validateProgress, readProgress, storeProgress, stats } from '../src/progress.js';

const record = (level, notes = '') => ({ level, notes, updatedAt: '2026-11-15T08:00:00.000Z' });
test('the agreed map contains 5 domains, 24 modules and 73 unique nodes', () => {
  assert.equal(domains.length, 5);
  assert.equal(domains.flatMap(domain => domain.modules).length, 24);
  assert.equal(allNodes.length, 73);
  assert.equal(new Set(allNodes.map(node => node.id)).size, 73);
  assert.deepEqual(domains.map(domain => domain.modules.flatMap(group => group.nodes).length), [13, 18, 15, 15, 12]);
  for (const node of allNodes) {
    assert.ok(node.name && node.points.length >= 3);
    assert.ok(node.id.startsWith(node.group.id + '.'));
  }
  assert.equal(levels.length, 4);
});
test('every visitor starts with a genuinely blank map', () => {
  assert.deepEqual(emptyProgress(), { schema: SCHEMA, nodes: {} });
  assert.deepEqual(stats(emptyProgress(), allNodes).counts, [73, 0, 0, 0]);
});
test('a backup roundtrip preserves levels, evidence and dates', () => {
  const original = { schema: SCHEMA, nodes: { '1.1.1': record(2, '业务场景\n本人职责\n验证证据') } };
  assert.deepEqual(validateProgress(JSON.parse(JSON.stringify(original))), original);
});
test('unknown schemas, nodes and invalid records are rejected before mutation', () => {
  for (const invalid of [
    null, {}, { schema: 'other/v1', nodes: {} }, { schema: SCHEMA, nodes: [] },
    { schema: SCHEMA, nodes: { missing: record(1) } },
    { schema: SCHEMA, nodes: { '1.1.1': record(4) } },
    { schema: SCHEMA, nodes: { '1.1.1': record(1.5) } },
    { schema: SCHEMA, nodes: { '1.1.1': record(1, {}) } },
    { schema: SCHEMA, nodes: { '1.1.1': { ...record(1), updatedAt: 'invalid' } } },
    { schema: SCHEMA, nodes: { '1.1.1': record(1, 'a'.repeat(30001)) } },
  ]) assert.throws(() => validateProgress(invalid));
});
test('restoring blank keeps notes and does not count as learned', () => {
  const data = { schema: SCHEMA, nodes: { '1.1.1': record(0, '继续保留我的笔记') } };
  const validated = validateProgress(data);
  assert.equal(validated.nodes['1.1.1'].notes, '继续保留我的笔记');
  assert.equal(stats(validated, allNodes).lit, 0);
});
test('missing storage and corrupt storage are distinguished', () => {
  assert.equal(readProgress({ getItem: () => null }).error, null);
  assert.ok(readProgress({ getItem: () => '{broken' }).error);
  assert.ok(readProgress({ getItem() { throw new Error('unavailable'); } }).error);
});
test('storage write failure is reported rather than falsely marked saved', () => {
  assert.match(storeProgress({ setItem() { throw new Error('quota'); } }, emptyProgress()), /未能保存/);
  let saved;
  assert.equal(storeProgress({ setItem(key, value) { saved = { key, value }; } }, emptyProgress()), null);
  assert.equal(saved.key, STORAGE_KEY);
  assert.deepEqual(JSON.parse(saved.value), emptyProgress());
});
test('summary distinguishes breadth from depth', () => {
  const data = { schema: SCHEMA, nodes: { '1.1.1': record(1), '1.1.2': record(2), '1.1.3': record(3) } };
  const summary = stats(data, domains[0].modules[0].nodes);
  assert.deepEqual(summary.counts, [0, 1, 1, 1]);
  assert.equal(summary.lit, 3);
  assert.equal(summary.depth, 2 / 3);
});
