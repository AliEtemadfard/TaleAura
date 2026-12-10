// CLI process/socket checks only. No UI, real credentials or model calls.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { ensureCompanion, startLocal } from './dev.mjs';
import { createCompanionServer } from './companion-server.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const usageDirectory = await mkdtemp(join(tmpdir(), 'taleaura-startup-usage-'));
assert.ok(resolve(usageDirectory).startsWith(resolve(tmpdir()) + sep));
try {
let server;
const session = await startLocal({ companionOptions: { port: 0, createServer: async () => {
  server = await createCompanionServer({ provider: 'nvidia' }, { usageDirectory }); return server;
} }, spawnWeb: () => {
  assert.equal(server.listening, true, 'relay must listen before the web process starts');
  return spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { windowsHide: true, stdio: 'ignore' });
} });
try {
  const url = `http://127.0.0.1:${session.relay.port}/api/companion/status`;
  const status = await (await fetch(url)).json();
  assert.deepEqual(status, { service: 'taleaura-companion', configured: false, provider: 'nvidia', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b', coversConfigured: false });
  const reused = await ensureCompanion({ port: session.relay.port, createServer: () => { throw new Error('must not start a duplicate'); } });
  assert.equal(reused.owned, false); await reused.close();
  assert.equal((await fetch(url)).status, 200, 'closing a reused handle must leave the external relay alive');
  await session.stop(); assert.equal(await session.done, 0);
  assert.equal(server.listening, false);
  assert.ok(session.web.exitCode !== null || session.web.signalCode !== null);
  await assert.rejects(fetch(url));
} finally { await session.stop(); }

const other = createServer((_req, res) => { res.end('{}'); });
other.listen(0, '127.0.0.1'); await once(other, 'listening');
try {
  await assert.rejects(ensureCompanion({ port: other.address().port }), /occupied by another service/);
  assert.equal(other.listening, true, 'unrelated service must not be stopped');
} finally { other.closeAllConnections(); await new Promise(resolve => other.close(resolve)); }
const disabled = await ensureCompanion({ port: 0, createServer: async () => { throw new Error('invalid private configuration'); }, createDisabledServer: () => createCompanionServer({ provider: 'nvidia' }, { usageDirectory }) });
try {
  const status = await (await fetch(`http://127.0.0.1:${disabled.port}/api/companion/status`)).json();
  assert.equal(status.configured, false);
} finally { await disabled.close(); }
console.log('PASS: relay ready before web spawn; startup without credentials and safe disabled endpoint on invalid config; reuse without duplicate/foreign-service shutdown; owned web/relay cleanup. No model request or browser automation.');
} finally { await rm(usageDirectory, { recursive: true, force: true }); }
