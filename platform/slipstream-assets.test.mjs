// Guard: every browser module reachable from the Slipstream entry points, and every
// page, must be served by the live (slipstream-only) server. Catches a new module or
// page that isn't in the server's allowlist (which would 404 and break the app).
import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createApp} from './server.mjs';

function fileURL(name) { return new URL('../slipstream/' + name, import.meta.url); }
function localImports(name) {
  let src = '';
  try { src = readFileSync(fileURL(name), 'utf8'); } catch { return []; }
  return [...src.matchAll(/from\s+['"]\.\/([\w.-]+\.mjs)['"]/g)].map(m => m[1]);
}
function graph(entries) {
  const seen = new Set(), queue = [...entries];
  while (queue.length) { const f = queue.shift(); if (seen.has(f)) continue; seen.add(f); for (const dep of localImports(f)) if (!seen.has(dep)) queue.push(dep); }
  return [...seen];
}

async function start(t) {
  const app = createApp({slipstream: true, slipstreamOnly: true});
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(r => { server.close(() => r()); server.closeAllConnections?.(); }));
  const get = path => new Promise((resolve, reject) => {
    const req = request({hostname: '127.0.0.1', port: server.address().port, path, method: 'GET'}, res => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject); req.setTimeout(2000, () => req.destroy(new Error('timeout'))); req.end();
  });
  return {get};
}

test('live server serves every browser module reachable from the entry points', async t => {
  const {get} = await start(t);
  const modules = graph(['app.mjs', 'projector-page.mjs', 'replay-page.mjs', 'pad.mjs']);
  assert.ok(modules.includes('classroom.mjs') && modules.includes('capabilities.mjs') && modules.includes('powerzone.mjs'), 'graph found the new modules');
  for (const m of modules) assert.equal(await get('/slipstream/' + m), 200, m + ' must be served');
});

test('live server serves every page', async t => {
  const {get} = await start(t);
  for (const page of ['/slipstream/', '/slipstream/index.html', '/slipstream/pad.html', '/slipstream/projector.html', '/slipstream/replay.html', '/slipstream/style.css']) {
    assert.equal(await get(page), 200, page + ' must be served');
  }
});
