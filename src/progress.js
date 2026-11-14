import { nodeById } from './data.js';

export const STORAGE_KEY = 'anjing.study.progress.v1';
export const SCHEMA = 'anjing-study/v1';
export const emptyProgress = () => ({ schema: SCHEMA, nodes: {} });

export function validateProgress(input) {
  if (!input || input.schema !== SCHEMA || !input.nodes || typeof input.nodes !== 'object' || Array.isArray(input.nodes)) throw new Error('这不是知识树的进度文件。');
  const nodes = {};
  for (const [id, record] of Object.entries(input.nodes)) {
    if (!nodeById.has(id)) throw new Error(`文件包含当前地图没有的节点：${id}`);
    if (!record || !Number.isInteger(record.level) || record.level < 0 || record.level > 3) throw new Error('文件中的学习等级无效。');
    if (typeof record.notes !== 'string' || record.notes.length > 30000) throw new Error('实践记录格式无效或内容过长。');
    if (typeof record.updatedAt !== 'string' || !Number.isFinite(Date.parse(record.updatedAt))) throw new Error('文件中的记录日期无效。');
    nodes[id] = { level: record.level, notes: record.notes, updatedAt: record.updatedAt };
  }
  return { schema: SCHEMA, nodes };
}

export function readProgress(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return { progress: raw ? validateProgress(JSON.parse(raw)) : emptyProgress(), error: null };
  } catch (error) {
    return { progress: emptyProgress(), error: error.message || '无法读取本机进度。' };
  }
}

export function storeProgress(storage, progress) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(progress)); return null; }
  catch { return '浏览器未能保存进度，请先导出备份；当前更改仍保留在本页。'; }
}

export function stats(progress, nodes) {
  const counts = [0, 0, 0, 0];
  for (const item of nodes) counts[progress.nodes[item.id]?.level || 0]++;
  return { counts, total: nodes.length, lit: nodes.length - counts[0], depth: counts.reduce((sum, count, level) => sum + count * level, 0) / (nodes.length * 3 || 1) };
}
