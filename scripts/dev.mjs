import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCompanionServer, createConfiguredCompanionServer } from './companion-server.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

export async function ensureCompanion({ port = 8787, createServer = createConfiguredCompanionServer, createDisabledServer = () => createCompanionServer({ provider: 'nvidia' }) } = {}) {
  if (port) {
    let response;
    try { response = await fetch(`http://127.0.0.1:${port}/api/companion/status`, { signal: AbortSignal.timeout(1500) }); } catch { /* Start if no listener; bind below also detects occupied ports. */ }
    if (response) {
      const status = await response.json().catch(() => null);
      if (!response.ok || status?.service !== 'taleaura-companion') throw new Error('Companion port is occupied by another service.');
      return { owned: false, port, close: async () => {} };
    }
  }
  let server;
  try { server = await createServer(); }
  catch {
    console.error('Companion configuration could not be loaded. Reading remains available; check .env or run npm run companion for details.');
    // A disabled endpoint keeps the reader available, without selecting another
    // live provider, exposing the configuration error or making a model call.
    server = await createDisabledServer();
  }
  await new Promise((resolve, reject) => {
    const failed = error => { server.off('listening', ready); reject(error); };
    const ready = () => { server.off('error', failed); resolve(); };
    server.once('error', failed); server.once('listening', ready); server.listen(port, '127.0.0.1');
  });
  return { owned: true, server, port: server.address().port, close: async () => {
    // Close only our listener; disconnects cancel any pending provider request.
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  } };
}

// Vite is started only after the relay is listening. No provider inference is
// performed by startup/status checks, and existing relays are never stopped.
export async function startLocal({ preview = false, companionOptions, spawnWeb } = {}) {
  const relay = await ensureCompanion(companionOptions);
  let web;
  try {
    web = spawnWeb ? spawnWeb() : spawn(process.execPath,
      [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), ...(preview ? ['preview'] : []), '--config', 'apps/web/vite.config.ts'],
      { cwd: root, stdio: 'inherit', windowsHide: true });
  } catch (error) { await relay.close(); throw error; }
  const webDone = new Promise(resolve => { web.once('error', () => resolve(1)); web.once('exit', code => resolve(code ?? 0)); });
  const killWeb = () => { if (web.exitCode === null && !web.killed) web.kill(); };
  process.once('exit', killWeb);
  let stopping;
  let finished;
  const done = new Promise(resolve => { finished = resolve; });
  const stop = (code = 0) => stopping ??= (async () => {
    killWeb(); await webDone; await relay.close(); process.off('exit', killWeb); finished(code);
  })();
  void webDone.then(code => stop(code));
  return { relay, web, stop, done };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const session = await startLocal({ preview: process.argv.includes('--preview') });
    console.log(`Companion relay ready on 127.0.0.1:${session.relay.port}${session.relay.owned ? '' : ' (existing service reused)'}`);
    const stop = () => { void session.stop(); };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
    process.exitCode = await session.done;
    process.off('SIGINT', stop); process.off('SIGTERM', stop);
  } catch {
    console.error('Local startup failed. Check .env and whether ports 5173/4173/8787 are already in use. Run npm run companion for relay configuration details.');
    process.exitCode = 1;
  }
}
