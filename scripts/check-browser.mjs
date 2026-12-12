import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:5186';
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await mkdir('output', { recursive: true });
try {
  await page.goto(base);
  assert.equal(await page.locator('[data-node]').count(), 73);
  assert.equal(await page.locator('[data-module]').count(), 24);
  assert.equal(await page.locator('[data-domain]').count(), 5);
  assert.equal(await page.locator('#garden h1, #garden header, #garden footer').count(), 0);
  assert.match(await page.locator('#garden').innerText(), /业务与技术决策/);
  assert.match(await page.locator('#garden').innerText(), /业务经营与责任边界/);
  assert.equal(await page.locator('[data-node][data-level="0"]').count(), 73);
  await page.screenshot({ path: 'output/desktop.png' });

  await page.locator('#open-plan').click();
  assert.match(await page.locator('.lesson-card').innerText(), /听写了 10 个词/);
  await page.screenshot({ path: 'output/today.png' });
  await page.locator('#route').selectOption({ label: 'RAG 与知识系统' });
  await page.locator('[data-priority="P2"]').click();
  assert.match(await page.locator('.plan-count').innerText(), /没有/);
  await page.locator('[data-priority="P0"]').click();
  await page.locator('.start-lesson').click();
  assert.equal(await page.locator('#panel-title').innerText(), '数学与优化基础');
  assert.equal(await page.locator('.lesson-card details[open]').count(), 0);
  await page.getByText('对照思路', { exact: true }).click();
  await page.getByText('面试追问', { exact: true }).click();
  assert.equal(await page.locator('.lesson-card details[open]').count(), 2);
  assert.match(await page.locator('.lesson-card').innerText(), /归一化/);
  assert.equal(await page.evaluate(() => localStorage.getItem('anjing.study.progress.v1')), null);
  await page.locator('#node-notes').fill('PRIVATE_QA_NOTE');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.qaCopy = text; } } }));
  await page.getByText('复制带学提示词', { exact: true }).click();
  const copied = await page.evaluate(() => window.qaCopy);
  assert.match(copied, /数学与优化基础/);
  assert.doesNotMatch(copied, /PRIVATE_QA_NOTE/);
  await page.getByRole('button', { name: 'L2 · 理解', exact: true }).click();
  await page.getByText('返回学习计划', { exact: true }).click();
  assert.match(await page.locator('.plan-count').innerText(), /1 \/ /);
  assert.equal(await page.locator('#route').inputValue(), 'RAG 与知识系统');
  assert.equal(await page.locator('[data-priority="P0"]').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-node="3.1.1"]').getAttribute('data-level'), '2');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  // Every node must actually be pointer-accessible after scrolling into view.
  for (const control of await page.locator('[data-node]').all()) {
    await control.scrollIntoViewIfNeeded();
    assert.equal(await control.evaluate(node => {
      const box = node.getBoundingClientRect();
      return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('[data-node]') === node;
    }), true, 'every desktop node must be clickable');
  }

  await page.locator('[data-node="1.1.1"]').click();
  await page.locator('dialog[open]').waitFor();
  assert.equal(await page.locator('#panel-title').innerText(), '业务理解与问题定义');
  assert.equal(await page.locator('.topics li').count(), 4);
  await page.getByRole('button', { name: 'L2 · 理解', exact: true }).click();
  await page.locator('#node-notes').fill('真实验证：场景、本人职责、决策与证据。\n<script>window.__unsafe = true</script>');
  assert.match(await page.locator('#save-status').innerText(), /已保存在/);
  await page.screenshot({ path: 'output/detail.png' });
  await page.keyboard.press('Escape');
  await page.reload();
  assert.equal(await page.locator('[data-node="1.1.1"]').getAttribute('data-level'), '2');
  await page.locator('[data-node="1.1.1"]').click();
  assert.match(await page.locator('#node-notes').inputValue(), /真实验证/);
  assert.equal(await page.evaluate(() => Boolean(window.__unsafe)), false);
  await page.getByRole('button', { name: '恢复留白', exact: true }).click();
  assert.equal(await page.locator('[data-node="1.1.1"]').getAttribute('data-level'), '0');
  assert.match(await page.locator('#node-notes').inputValue(), /真实验证/);
  await page.getByRole('button', { name: 'L3 · 实践与负责', exact: true }).click();
  await page.keyboard.press('Escape');

  // Keyboard operation and focus restoration.
  await page.locator('[data-node="2.1.1"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#panel-title').innerText(), '数据结构与算法思维');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.node), '2.1.1');

  await page.locator('#open-garden').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出进度', exact: true }).click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^anjing-study-/);
  await download.saveAs('output/backup.json');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  assert.equal(await page.locator('[data-node][data-level="0"]').count(), 73);
  await page.locator('#open-garden').click();
  await page.locator('#import-file').setInputFiles('output/backup.json');
  await page.getByRole('button', { name: '合并导入', exact: true }).waitFor();
  assert.equal(await page.locator('[data-node="1.1.1"]').getAttribute('data-level'), '0', 'import requires confirmation');
  await page.getByRole('button', { name: '合并导入', exact: true }).click();
  assert.equal(await page.locator('[data-node="1.1.1"]').getAttribute('data-level'), '3');
  await page.locator('#import-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"schema":"other/v1","nodes":{}}') });
  await page.waitForFunction(() => document.querySelector('#save-status')?.textContent.includes('未导入'));
  assert.match(await page.locator('#save-status').innerText(), /未导入/);
  assert.equal(await page.locator('[data-node="1.1.1"]').getAttribute('data-level'), '3');
  await page.keyboard.press('Escape');

  // Screenshots with test progress are local QA only. No test progress ships.
  await page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem('anjing.study.progress.v1'));
    document.querySelectorAll('[data-node]').forEach((leaf, index) => {
      if (index % 3 === 0) store.nodes[leaf.dataset.node] = { level: index % 3 + 1, notes: '', updatedAt: new Date().toISOString() };
      if (index % 7 === 0) store.nodes[leaf.dataset.node] = { level: 3, notes: '', updatedAt: new Date().toISOString() };
      if (index % 5 === 0) store.nodes[leaf.dataset.node] = { level: 2, notes: '', updatedAt: new Date().toISOString() };
    });
    localStorage.setItem('anjing.study.progress.v1', JSON.stringify(store));
  });
  await page.reload();
  await page.screenshot({ path: 'output/growth.png' });
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('#open-plan').click();
    await page.locator('#route').selectOption({ label: 'Harness 与 Agent 运行时' });
    if (width === 390) await page.screenshot({ path: 'output/mobile-plan.png' });
    await page.locator('.start-lesson').click();
    assert.match(await page.locator('#panel-title').innerText(), /任务建模/);
    await page.getByText('对照思路', { exact: true }).click();
    assert.equal(await page.evaluate(() => document.querySelector('dialog').scrollWidth > document.querySelector('dialog').clientWidth), false);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.equal(await page.locator('[data-node]').count(), 73);
    const leaf = page.locator('[data-node="5.4.3"]');
    await leaf.scrollIntoViewIfNeeded();
    await leaf.click();
    assert.equal(await page.locator('#panel-title').innerText(), '业务经营与责任边界');
    assert.equal(await page.evaluate(() => document.querySelector('dialog').scrollWidth > document.querySelector('dialog').clientWidth), false);
    await page.locator('#node-notes').fill('移动端输入检查');
    if (width === 390) await page.screenshot({ path: 'output/mobile-detail.png' });
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.scrollTo(0, 0));
    if (width === 390) await page.screenshot({ path: 'output/mobile.png', fullPage: true });
  }

  await page.evaluate(() => {
    const old = { level: 2, notes: '旧版练习记录', updatedAt: '2020-01-01T00:00:00.000Z' };
    localStorage.setItem('anjing.study.progress.v1', JSON.stringify({ schema: 'anjing-study/v1', nodes: { '3.5.3': old } }));
  });
  await page.reload();
  await page.goto(new URL('/#today', base).href);
  await page.locator('.reviews summary').click();
  await page.locator('.reviews button').click();
  assert.equal(await page.locator('#node-notes').inputValue(), '旧版练习记录');
  await page.getByRole('button', { name: 'L2 · 理解', exact: true }).click();
  await page.getByText('返回学习计划', { exact: true }).click();
  assert.equal(await page.locator('.reviews').count(), 0);
  await page.goto(new URL('/#1.2.1', base).href);
  await page.getByRole('heading', { name: '领域建模与业务规则' }).waitFor();
  await page.evaluate(() => localStorage.setItem('anjing.study.progress.v1', '{broken'));
  await page.reload();
  await page.getByRole('button', { name: 'L1 · 知道', exact: true }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('anjing.study.progress.v1')), '{broken');
  assert.match(await page.locator('#save-status').innerText(), /未覆盖/);

  // Disabled storage does not crash the tree and never reports a successful save.
  const blocked = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await blocked.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new Error('storage disabled'); };
    Storage.prototype.setItem = () => { throw new Error('storage disabled'); };
  });
  const blockedPage = await blocked.newPage();
  await blockedPage.goto(base);
  await blockedPage.locator('[data-node="1.1.1"]').click();
  await blockedPage.getByRole('button', { name: 'L1 · 知道', exact: true }).click();
  assert.match(await blockedPage.locator('#save-status').innerText(), /未能保存/);
  assert.equal(await blockedPage.locator('[data-node="1.1.1"]').getAttribute('data-level'), '1');
  assert.deepEqual(errors, []);
  console.log('Browser checks passed: 73 nodes, routes, tutor prompt, review, shortcuts, levels, safe notes, keyboard, backup, 390/320px, corrupt and unavailable storage.');
  await blocked.close();
} finally { await browser.close(); }
