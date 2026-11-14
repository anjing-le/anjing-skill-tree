import { domains, allNodes, nodeById, levels } from './data.js';
import { STORAGE_KEY, readProgress, storeProgress, validateProgress, stats } from './progress.js';

const $ = selector => document.querySelector(selector);
const garden = $('#garden');
const dialog = $('#details');
let storage;
try { storage = window.localStorage; } catch { storage = { getItem() { throw new Error('浏览器存储不可用。'); }, setItem() { throw new Error(); } }; }
const loaded = readProgress(storage);
let progress = loaded.progress;
let storageError = loaded.error;
let selection = { kind: 'overview' };
let returnFocus = null;

function el(tag, attrs = {}, children = []) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') element.className = value;
    else if (key === 'text') element.textContent = value;
    else element.setAttribute(key, value);
  }
  for (const child of children) if (child) element.append(typeof child === 'string' ? document.createTextNode(child) : child);
  return element;
}
function svgEl(tag, attrs = {}, children = []) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  element.append(...children);
  return element;
}
function button(text, handler, className = '') {
  const element = el('button', { type: 'button', class: className, text });
  element.addEventListener('click', handler);
  return element;
}
const itemsOf = domain => domain.modules.flatMap(group => group.nodes);
function announce(text) { $('#announcement').textContent = text; }
function persist() {
  storageError = storeProgress(storage, progress);
  const feedback = $('#save-status');
  if (feedback) { feedback.textContent = storageError || '已保存在此浏览器'; feedback.classList.toggle('error', Boolean(storageError)); }
}
function saveNode(id, changes) {
  const previous = progress.nodes[id] || { level: 0, notes: '' };
  progress.nodes[id] = { ...previous, ...changes, updatedAt: new Date().toISOString() };
  persist(); updateGarden();
}

function curve(from, to, weight, className = 'twig') {
  const bend = (to.y - from.y) * .45;
  return svgEl('path', { d: `M${from.x},${from.y} C${from.x + (to.x - from.x) * .12},${from.y + bend} ${to.x - (to.x - from.x) * .18},${to.y - bend * .4} ${to.x},${to.y}`, class: className, 'stroke-width': weight });
}
function interactive(node, onClick) {
  node.addEventListener('click', onClick);
  node.addEventListener('keydown', event => {
    if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); onClick(event); }
  });
  return node;
}

function renderGarden() {
  const narrow = window.matchMedia('(max-width: 680px)').matches;
  const width = narrow ? 380 : 1240;
  const height = narrow ? 1790 : 940;
  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, class: 'tree', 'aria-label': '知识树，五个领域，二十四个模块，七十三个知识节点。选择叶片查看知识和学习等级。', role: 'group' });
  const defs = svgEl('defs');
  const paper = svgEl('filter', { id: 'pencil', x: '-15%', y: '-15%', width: '130%', height: '130%' }, [
    svgEl('feTurbulence', { type: 'fractalNoise', baseFrequency: '.045', numOctaves: '2', seed: '8', result: 'noise' }),
    svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'noise', scale: '1.1', xChannelSelector: 'R', yChannelSelector: 'G' }),
  ]);
  defs.append(paper);
  const crayon = svgEl('pattern', { id: 'crayon', width: '9', height: '9', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(23)' }, [
    svgEl('path', { d: 'M0 1H7 M2 5H9 M0 8H4', stroke: '#f8f4e9', 'stroke-width': '1', opacity: '.35' }),
  ]);
  defs.append(crayon); svg.append(defs);
  const branches = svgEl('g', { class: 'branches', 'aria-hidden': 'true' });
  const nodes = svgEl('g', { class: 'nodes' });
  const origin = narrow ? { x: 28, y: 1685 } : { x: 620, y: 804 };
  if (narrow) branches.append(svgEl('path', { d: 'M28 1685 C20 1310 35 930 28 545 S19 220 28 110', class: 'trunk', 'stroke-width': '3' }));
  else {
    branches.append(svgEl('path', { d: 'M620 831 C611 776 630 745 619 697', class: 'trunk', 'stroke-width': '5.8' }));
    branches.append(svgEl('path', { d: 'M624 830 C630 785 621 747 623 701', class: 'trunk-echo', 'stroke-width': '1.4' }));
  }
  const centers = [{ x: 165, y: 448 }, { x: 335, y: 228 }, { x: 620, y: 148 }, { x: 905, y: 228 }, { x: 1075, y: 448 }];
  domains.forEach((domain, d) => {
    const center = narrow ? { x: 190, y: 165 + d * 320 } : centers[d];
    const base = narrow ? { x: 28, y: center.y + 95 } : { x: 620 + (d - 2) * 4, y: 754 - (2 - Math.abs(d - 2)) * 37 };
    if (narrow) branches.append(curve(base, center, 2.3, 'bough'));
    else {
      const direction = Math.atan2(base.y - center.y, base.x - center.x);
      const gaps = Array.from({ length: domain.modules.length }, (_, i) => -Math.PI + i * Math.PI * 2 / domain.modules.length);
      const distance = angle => Math.abs(Math.atan2(Math.sin(angle - direction), Math.cos(angle - direction)));
      const entry = gaps.sort((a, b) => distance(a) - distance(b))[0];
      branches.append(svgEl('path', { d: `M${base.x} ${base.y} C${base.x + (center.x - base.x) * .45} ${base.y - 90} ${center.x + Math.cos(entry) * 155} ${center.y + Math.sin(entry) * 155} ${center.x} ${center.y}`, class: 'bough', 'stroke-width': '2.6' }));
    }
    domain.modules.forEach((group, m) => {
      let joint, angle;
      if (narrow) {
        const col = m % 3, row = Math.floor(m / 3);
        joint = { x: 83 + col * 104, y: center.y - 63 + row * 140 };
        angle = row === 0 ? -Math.PI / 2 : Math.PI / 2;
      } else {
        angle = -Math.PI + (m + .5) * (Math.PI * 2 / domain.modules.length);
        joint = { x: center.x + Math.cos(angle) * 86, y: center.y + Math.sin(angle) * 71 };
      }
      branches.append(curve(center, joint, 1.45));
      group.nodes.forEach((item, n) => {
        const perpendicular = (n - (group.nodes.length - 1) / 2) * (narrow ? 30 : 32);
        const tip = { x: joint.x + Math.cos(angle) * 38 - Math.sin(angle) * perpendicular, y: joint.y + Math.sin(angle) * 38 + Math.cos(angle) * perpendicular };
        branches.append(curve(joint, tip, 1.1));
        const leaf = interactive(svgEl('g', { class: 'leaf', transform: `translate(${tip.x} ${tip.y})`, role: 'button', tabindex: '0', 'data-node': item.id, 'data-level': '0', style: `--leaf:${domain.color};--soft:${domain.soft}` }), () => openPanel({ kind: 'node', id: item.id }));
        leaf.append(svgEl('circle', { r: narrow ? 21 : 20, class: 'hit' }));
        const rotation = angle * 180 / Math.PI + 90 + (n - 1) * 8;
        const shape = svgEl('g', { class: 'leaf-shape', transform: `rotate(${rotation})` });
        const path = 'M0 -18 C12 -15 15 -4 10 7 C7 14 2 17 0 19 C-6 15 -13 8 -11 -2 C-10 -10 -5 -16 0 -18Z';
        shape.append(svgEl('path', { d: path, class: 'leaf-fill' }));
        shape.append(svgEl('path', { d: path, fill: 'url(#crayon)', class: 'leaf-grain' }));
        shape.append(svgEl('path', { d: 'M0 14 Q-2 1 0 -11 M-1 5 -7 -2 M0 0 6 -6', class: 'leaf-vein' }));
        shape.append(svgEl('circle', { cx: '0', cy: '1', r: '2.4', class: 'leaf-heart' }));
        leaf.append(shape); nodes.append(leaf);
      });
      const bud = interactive(svgEl('g', { transform: `translate(${joint.x} ${joint.y})`, class: 'bud', role: 'button', tabindex: '0', 'aria-label': group.name, style: `--leaf:${domain.color};--soft:${domain.soft}` }), () => openPanel({ kind: 'module', id: group.id }));
      bud.append(svgEl('circle', { r: '15', class: 'hit' }));
      bud.append(svgEl('path', { d: 'M-6 -2 Q-8 -9 0 -8 Q7 -9 8 -1 Q7 7 0 7 Q-7 6 -6 -2Z', class: 'bud-shell' }));
      bud.append(svgEl('circle', { r: '2.5', class: 'bud-dot', 'data-module': group.id })); nodes.append(bud);
    });
    const flower = interactive(svgEl('g', { transform: `translate(${center.x} ${center.y})`, class: 'flower', role: 'button', tabindex: '0', 'aria-label': domain.name, style: `--leaf:${domain.color};--soft:${domain.soft}` }), () => openPanel({ kind: 'domain', id: domain.id }));
    flower.append(svgEl('circle', { r: '23', class: 'hit' }));
    flower.append(svgEl('path', { d: 'M0 -14 Q10 -19 12 -9 Q22 -8 14 2 Q20 14 8 14 Q0 23 -7 14 Q-20 16 -14 3 Q-24 -7 -12 -10 Q-11 -22 0 -14Z', class: 'flower-petal' }));
    flower.append(svgEl('circle', { r: '6', class: 'flower-center', 'data-domain': domain.id })); nodes.append(flower);
  });
  const groundY = narrow ? 1710 : 860;
  const groundX = narrow ? 28 : 620;
  branches.append(svgEl('path', { d: `M${groundX} ${origin.y} Q${groundX - 1} ${groundY - 8} ${groundX - 18} ${groundY + 5} M${groundX} ${groundY - 20} Q${groundX + 2} ${groundY - 2} ${groundX + 24} ${groundY + 3} M${groundX - 18} ${groundY + 5} l-15 6 m15 -6 -2 12 M${groundX + 24} ${groundY + 3} l14 7`, class: 'root-line' }));
  branches.append(svgEl('path', { d: `M${groundX - 38} ${groundY - 7} Q${groundX} ${groundY - 13} ${groundX + 44} ${groundY - 6}`, class: 'ground-line' }));
  svg.append(branches, nodes);
  garden.replaceChildren(el('div', { class: 'tree-view' }, [svg]));
  updateGarden();
}

function updateGarden() {
  for (const leaf of garden.querySelectorAll('[data-node]')) {
    const id = leaf.dataset.node, item = nodeById.get(id), level = progress.nodes[id]?.level || 0;
    leaf.dataset.level = level;
    leaf.setAttribute('aria-label', `${item.domain.name}，${item.group.name}，${item.name}，${levels[level].name}`);
  }
  for (const domain of domains) {
    const summary = stats(progress, itemsOf(domain));
    const marker = garden.querySelector(`[data-domain="${domain.id}"]`);
    if (marker) marker.style.opacity = .25 + summary.depth * .75;
    for (const group of domain.modules) {
      const marker = garden.querySelector(`[data-module="${group.id}"]`);
      if (marker) marker.style.opacity = .15 + stats(progress, group.nodes).depth * .85;
    }
  }
}

function openPanel(next) {
  selection = next;
  if (!dialog.open) { returnFocus = document.activeElement; dialog.showModal(); }
  renderPanel();
  dialog.scrollTop = 0;
  $('#close-details').focus({ preventScroll: true });
}
function closePanel() { dialog.close(); }
$('#close-details').addEventListener('click', closePanel);
dialog.addEventListener('close', () => { if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true }); });
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closePanel();
});
$('#open-garden').addEventListener('click', () => openPanel({ kind: 'overview' }));

function heading(name, subtitle) {
  const group = el('div', { class: 'panel-heading' }, [el('h1', { id: 'panel-title', text: name })]);
  if (subtitle) group.append(el('p', { class: 'intro', text: subtitle }));
  return group;
}
function crumb(name, next) { return button(name, () => openPanel(next)); }
function summary(nodes) {
  const data = stats(progress, nodes);
  return el('div', { class: 'summary' }, [
    el('p', { text: `${data.lit} / ${data.total} 个节点已点亮` }),
    el('div', { class: 'summary-track', 'aria-hidden': 'true' }, data.counts.map((count, level) => el('span', { class: `segment level-${level}`, style: `flex:${count}` }))),
    el('div', { class: 'summary-legend' }, levels.slice(1).map((level, i) => el('span', { text: `${level.short} ${data.counts[i + 1]}` }))),
  ]);
}
function listing(name, subtitle, handler, domain, level) {
  const control = button('', handler, 'list-row');
  control.style.setProperty('--leaf', domain.color);
  control.style.setProperty('--soft', domain.soft);
  control.append(el('span', { class: `list-dot level-${level ?? 0}`, 'aria-hidden': 'true' }), el('span', { class: 'list-copy' }, [el('span', { text: name }), subtitle ? el('small', { text: subtitle }) : null]));
  control.append(el('span', { class: 'row-arrow', 'aria-hidden': 'true', text: '›' }));
  return control;
}
function renderPanel() {
  const content = $('#panel-content'), breadcrumbs = $('#breadcrumbs');
  content.replaceChildren(); breadcrumbs.replaceChildren();
  breadcrumbs.append(crumb('知识树', { kind: 'overview' }));
  let domain, group, item;
  if (selection.kind === 'node') { item = nodeById.get(selection.id); domain = item.domain; group = item.group; }
  if (selection.kind === 'domain') domain = domains.find(d => d.id === selection.id);
  if (selection.kind === 'module') {
    domain = domains.find(d => d.modules.some(m => m.id === selection.id));
    group = domain.modules.find(m => m.id === selection.id);
  }
  if (domain) {
    content.style.setProperty('--leaf', domain.color); content.style.setProperty('--soft', domain.soft);
    breadcrumbs.append(crumb(domain.name, { kind: 'domain', id: domain.id }));
  }
  if (group) breadcrumbs.append(crumb(group.name, { kind: 'module', id: group.id }));
  if (selection.kind === 'overview') {
    content.style.removeProperty('--leaf'); content.style.removeProperty('--soft');
    content.append(heading('慢慢生长', '五个领域，一点一点理解，也一点一点实践。'), summary(allNodes));
    const list = el('div', { class: 'node-list' });
    domains.forEach(d => {
      const count = stats(progress, itemsOf(d));
      list.append(listing(d.name, `${count.lit} / ${count.total}`, () => openPanel({ kind: 'domain', id: d.id }), d));
    });
    content.append(list);
    const legend = el('section', { class: 'level-guide' }, [el('h2', { text: '叶片的三次生长' })]);
    levels.slice(1).forEach((level, i) => legend.append(el('div', { class: 'guide-row' }, [el('span', { class: `guide-leaf level-${i + 1}`, 'aria-hidden': 'true' }), el('div', {}, [el('h3', { text: level.name }), el('p', { text: level.description })])])));
    content.append(legend);
    const backup = el('section', { class: 'backup' }, [el('h2', { text: '留一份备份' }), el('p', { text: '进度和笔记只保存在此浏览器，不会上传到公开仓库。换设备、换域名或清理浏览器前，请导出；在另一台设备导入后继续。' })]);
    backup.append(el('div', { class: 'backup-actions' }, [button('导出进度', exportProgress), button('导入备份', () => $('#import-file').click())]));
    backup.append(el('p', { id: 'save-status', class: storageError ? 'save-status error' : 'save-status', role: 'status', text: storageError || '所有节点初始留白，等级由你自己确认。' }));
    content.append(backup);
    return;
  }
  if (selection.kind === 'domain') {
    content.append(heading(domain.name, domain.purpose), summary(itemsOf(domain)));
    const list = el('div', { class: 'node-list' });
    domain.modules.forEach(m => { const count = stats(progress, m.nodes); list.append(listing(m.name, `${count.lit} / ${count.total}`, () => openPanel({ kind: 'module', id: m.id }), domain)); });
    content.append(list); return;
  }
  if (selection.kind === 'module') {
    content.append(heading(group.name), summary(group.nodes));
    const list = el('div', { class: 'node-list' });
    group.nodes.forEach(n => { const level = progress.nodes[n.id]?.level || 0; list.append(listing(n.name, levels[level].name, () => openPanel({ kind: 'node', id: n.id }), domain, level)); });
    content.append(list); return;
  }
  const record = progress.nodes[item.id] || { level: 0, notes: '' };
  content.append(heading(item.name));
  const topics = el('section', { class: 'topics' }, [el('h2', { text: '具体学什么' }), el('ul', {}, item.points.map(point => el('li', { text: point })))]);
  content.append(topics);
  const learning = el('section', { class: 'learning' }, [el('h2', { text: '走到了哪里' })]);
  const choices = el('div', { class: 'level-choices', role: 'group', 'aria-label': '学习等级' });
  levels.slice(1).forEach((level, index) => {
    const value = index + 1;
    const choice = button('', () => {
      saveNode(item.id, { level: value });
      choices.querySelectorAll('button').forEach((control, i) => control.setAttribute('aria-pressed', String(i + 1 === value)));
      $('#level-description').textContent = level.description;
      $('#evidence-hint').textContent = level.evidence;
      announce(`${item.name}，${level.name}`);
    }, 'level-choice');
    choice.setAttribute('aria-pressed', String(record.level === value));
    choice.append(el('span', { class: `guide-leaf level-${value}`, 'aria-hidden': 'true' }), el('span', { text: level.name }));
    choices.append(choice);
  });
  learning.append(choices, el('p', { id: 'level-description', class: 'level-description', text: levels[record.level].description }));
  const clear = button('恢复留白', () => {
    saveNode(item.id, { level: 0 });
    choices.querySelectorAll('button').forEach(control => control.setAttribute('aria-pressed', 'false'));
    $('#level-description').textContent = levels[0].description;
    $('#evidence-hint').textContent = '可以先记录一个问题、一次判断，或一份实践证据。';
    announce(`${item.name}已恢复留白，笔记保留。`);
  }, 'quiet-button');
  learning.append(clear); content.append(learning);
  const notes = el('section', { class: 'notes' });
  const textarea = el('textarea', { id: 'node-notes', rows: '6', maxlength: '30000', placeholder: '场景、我的职责、关键判断、验证结果，或者还没有想清楚的问题……', 'aria-describedby': 'evidence-hint save-status' });
  textarea.value = record.notes;
  textarea.addEventListener('input', () => saveNode(item.id, { notes: textarea.value }));
  notes.append(el('label', { for: 'node-notes', text: '我的理解与实践' }), el('p', { id: 'evidence-hint', class: 'field-hint', text: levels[record.level].evidence || '可以先记录一个问题、一次判断，或一份实践证据。' }), textarea,
    el('p', { id: 'save-status', class: storageError ? 'save-status error' : 'save-status', role: 'status', text: storageError || '填写后自动保存在此浏览器' }));
  content.append(notes);
}

function exportProgress() {
  const data = { ...progress, exportedAt: new Date().toISOString() };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = el('a', { href: url, download: `anjing-study-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  announce('已导出知识树进度与笔记。');
}
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files?.[0]; event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 10_000_000) throw new Error('备份文件超过 10 MB，无法导入。');
    const incoming = validateProgress(JSON.parse(await file.text()));
    const candidates = Object.entries(incoming.nodes).filter(([id, record]) => !progress.nodes[id] || Date.parse(record.updatedAt) > Date.parse(progress.nodes[id].updatedAt));
    const content = $('#panel-content');
    content.replaceChildren(heading('合并这份备份', `文件包含 ${Object.keys(incoming.nodes).length} 条记录，其中 ${candidates.length} 条比本机更新。按记录时间合并，保留本机较新的内容。`));
    content.append(el('p', { class: 'intro', text: '如果在两台设备分别修改过同一节点，请先导出本机备份；本次以整条记录的更新时间判断，不合并笔记正文。' }));
    content.append(el('div', { class: 'backup-actions' }, [button('先导出本机', exportProgress), button('合并导入', () => {
      for (const [id, record] of candidates) progress.nodes[id] = record;
      persist(); updateGarden(); renderPanel();
      const feedback = $('#save-status');
      if (feedback && !storageError) feedback.textContent = `已合并 ${candidates.length} 条记录。`;
      announce(storageError || `已合并 ${candidates.length} 条记录。`);
    }), button('取消', renderPanel)]));
  } catch (error) {
    const feedback = $('#save-status');
    if (feedback) { feedback.textContent = `未导入：${error.message}`; feedback.classList.add('error'); }
    announce(`未导入：${error.message}`);
  }
});

window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY) return;
  const incoming = readProgress(storage);
  if (incoming.error) { storageError = incoming.error; announce(storageError); return; }
  for (const [id, record] of Object.entries(incoming.progress.nodes)) {
    if (!progress.nodes[id] || Date.parse(record.updatedAt) > Date.parse(progress.nodes[id].updatedAt)) progress.nodes[id] = record;
  }
  updateGarden();
  if (dialog.open && document.activeElement?.tagName !== 'TEXTAREA') renderPanel();
});
window.matchMedia('(max-width: 680px)').addEventListener('change', renderGarden);
renderGarden();
