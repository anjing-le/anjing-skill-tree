import { mkdir, copyFile, cp, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

let commit = process.env.CF_PAGES_COMMIT_SHA || '';
if (!/^[a-f0-9]{40}$/i.test(commit)) {
  try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { commit = null; }
}
await mkdir('dist', { recursive: true });
for (const name of ['index.html', 'seed.svg']) await copyFile(name, `dist/${name}`);
await cp('src', 'dist/src', { recursive: true });
await cp('public', 'dist', { recursive: true });
await writeFile('dist/build-info.json', JSON.stringify({ schemaVersion: 1, commit, builtAt: new Date().toISOString() }, null, 2) + '\n');
console.log('Built static site in dist/');
