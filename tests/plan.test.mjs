import test from 'node:test';
import assert from 'node:assert/strict';
import { allNodes, priorities, tracks, capabilities, nodeById } from '../src/data.js';
import { emptyProgress, validateProgress } from '../src/progress.js';
import { studyPlan, skillsOf, priorityOf, tutorPrompt } from '../src/plan.js';

const now = Date.UTC(2026, 0, 10);
const record = (level, days) => ({
  level, notes: '私人记录', updatedAt: new Date(now - days * 86400000).toISOString(),
});

test('original v1 IDs, notes and levels survive without remapping', () => {
  const backup = emptyProgress();
  [4,6,5,5,4].forEach((groups, d) => {
    for (let m = 1; m <= groups; m++) {
      for (let i = 1; i <= (d === 0 && m === 2 ? 4 : 3); i++)
        backup.nodes[[d + 1, m, i].join('.')] = record(i % 4, m);
    }
  });
  assert.equal(Object.keys(backup.nodes).length, 73);
  assert.deepEqual(validateProgress(backup), backup);
});
test('each node has a unique case, a decision, practice, one priority and a capability', () => {
  assert.equal(new Set(allNodes.map(item => item.question)).size, allNodes.length);
  assert.deepEqual(priorities.flatMap(p => p.ids).sort(), [...nodeById.keys()].sort());
  assert.equal(capabilities.length, 9);
  for (const path of [...priorities, ...tracks, ...capabilities]) {
    assert.ok(path.ids.length > 0);
    assert.equal(path.ids.length, new Set(path.ids).size);
    path.ids.forEach(id => assert.ok(nodeById.has(id), id));
  }
  for (const item of allNodes) {
    assert.ok(item.question && item.reasoning && item.exercise);
    if (priorityOf(item.id) === 'P0') assert.ok(item.followUp);
    assert.ok(skillsOf(item.id).length);
    assert.match(priorityOf(item.id), /^P[012]$/);
    const prompt = tutorPrompt(item);
    assert.ok(prompt.includes(item.question) && !prompt.includes(item.reasoning));
  }
});
test('paths share records; recommendations never grade or mutate them', () => {
  const data = emptyProgress();
  const first = studyPlan(data).next;
  assert.equal(first.id, '1.2.1');
  data.nodes[first.id] = record(1, 0);
  assert.equal(studyPlan(data).next, first);
  data.nodes[first.id] = record(2, 0);
  const snapshot = structuredClone(data);
  assert.equal(studyPlan(data).next.id, '3.5.1');
  assert.equal(studyPlan(data, '复杂业务建模').understood, 1);
  assert.equal(studyPlan(data, 'RAG 与知识系统', 'P2').nodes.length, 0);
  assert.deepEqual(snapshot, data);
  for (const id of priorities[0].ids) data.nodes[id] = record(2, 0);
  assert.equal(studyPlan(data, '', 'P0').next, undefined);
  assert.equal(priorityOf(studyPlan(data).next.id), 'P1');
});
test('review deadlines respect level, time, reset and route filters', () => {
  const data = emptyProgress();
  for (const [level, days] of [[1, 1], [2, 7], [3, 30]]) {
    data.nodes['1.2.1'] = record(level, days);
    assert.equal(studyPlan(data, '', '', now - 1).reviews.length, 0);
    assert.equal(studyPlan(data, '', '', now).reviews.length, 1);
    assert.equal(studyPlan(data, '算法与模型训练', '', now).reviews.length, 0);
  }
  data.nodes['1.2.1'] = record(0, 100);
  assert.equal(studyPlan(data, '', '', now).reviews.length, 0);
});
