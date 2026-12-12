import { nodeById, priorities, tracks, capabilities } from './data.js';

const schedule = priorities.flatMap(group => group.ids);
const ranks = new Map(priorities.flatMap(group => group.ids.map(id => [id, group.name])));
export const priorityOf = id => ranks.get(id);
export const skillsOf = id => capabilities.filter(group => group.ids.includes(id));
const levelOf = (data, id) => data.nodes[id]?.level || 0;

export function studyPlan(data, route = '', priority = '', now = Date.now()) {
  const path = [...tracks, ...capabilities].find(group => group.name === route);
  const ids = (path?.ids || schedule).filter(id => !priority || priorityOf(id) === priority);
  const nodes = ids.map(id => nodeById.get(id));
  const understood = ids.filter(id => levelOf(data, id) >= 2).length;
  const next = nodes.find(item => levelOf(data, item.id) < 2);
  // 只用已有记录推导复习时间；访问、查看答案、切换路线都不会写进度。
  const reviewAt = id => Date.parse(data.nodes[id].updatedAt) + [0, 1, 7, 30][levelOf(data, id)] * 86400000;
  const reviews = nodes.filter(item => levelOf(data, item.id) > 0 && now >= reviewAt(item.id))
    .sort((a, b) => reviewAt(a.id) - reviewAt(b.id));
  return { nodes, understood, next, reviews };
}

export function tutorPrompt(item) {
  return [
    '请用中文带我学「' + item.name + '」。先只问下面这道题，等我答完再继续，不要先给答案。',
    item.question,
    ...(item.followUp ? ['等我回答后再追问：' + item.followUp] : []),
    '结合我的回答追问一个反例，补充最少必要原理，解释选型与代价。范围：' + item.points.join('；') + '。',
    '最后引导我完成练习：' + item.exercise,
    '请区分知道用途（L1）、能解释取舍与失败（L2）、有本人实践、验证和责任证据（L3）。给出理由和一个待补缺口，不替我点亮。',
  ].join('\n');
}
