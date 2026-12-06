// Synthetic provider doubles only; never loads .env or contacts Cloudflare/NVIDIA.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { createCompanionServer } from './companion-server.mjs';
import { CLOUDFLARE_IMAGE_MODEL, decodeCloudflareImage } from './cover-provider.mjs';

export async function checkCloudflareCover(request, brief, artifact, expectedPrompt) {
  const folder = await mkdtemp(join(tmpdir(), 'taleaura-cloudflare-check-'));
  const accountId = 'a'.repeat(32);
  const config = { provider: 'nvidia', key: 'synthetic-chat-key', imageProvider: 'cloudflare', cloudflareAccountId: accountId, cloudflareKey: 'synthetic-cloudflare-key', imageKey: 'must-not-use-nvidia-image-key' };
  const dependencies = { usageDirectory: folder, debugDirectory: folder, coverDebugDirectory: folder };
  const traceId = '12345678-1234-4234-8234-123456789abc';
  let mode = 'ok', calls = [];
  const fetcher = async (url, options) => {
    calls.push(String(url));
    assert.equal(options.redirect, 'error');
    if (String(url).includes('/chat/completions')) {
      assert.equal(options.headers.Authorization, 'Bearer synthetic-chat-key');
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(brief), reasoning: 'PRIVATE_REASONING' } }] });
    }
    assert.equal(String(url), `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_IMAGE_MODEL}`);
    assert.equal(options.headers.Authorization, 'Bearer synthetic-cloudflare-key');
    assert.equal(options.headers['Content-Type'], undefined, 'fetch must generate the multipart boundary');
    // Serialize the actual request, then parse it as the remote server would.
    const wire = new Request(url, options);
    assert.ok(wire.headers.get('content-type').startsWith('multipart/form-data; boundary='));
    const form = await wire.formData();
    assert.deepEqual([...form.keys()], ['prompt', 'width', 'height']);
    assert.equal(form.get('prompt'), expectedPrompt.replace(/\r?\n/g, '\r\n'), 'send the short visual brief with exact logged line endings');
    assert.ok(Array.from(form.get('prompt')).length <= 1600);
    assert.equal(form.get('width'), '1024'); assert.equal(form.get('height'), '1024');
    if (mode === 'network') throw new Error('private upstream text synthetic-cloudflare-key');
    if (Number.isInteger(mode)) return Response.json({ error: 'PRIVATE_BODY synthetic-cloudflare-key' }, { status: mode });
    if (mode === 'html') return new Response('PRIVATE_BODY', { status: 403, headers: { 'Content-Type': 'text/html' } });
    if (mode === 'providerError') return Response.json({ success: false, errors: [{ message: 'PRIVATE_BODY' }] });
    if (mode === 'invalidImage') return Response.json({ success: true, result: { image: Buffer.from('<svg>unsafe</svg>').toString('base64') } });
    // Even an unexpected credential echoed in allowed metadata must be redacted.
    return Response.json({ success: true, errors: [], result: { image: artifact.artifacts[0].base64 } }, { headers: { 'x-request-id': 'synthetic-cloudflare-key' } });
  };
  let fixtureError;
  const server = await createCompanionServer(config, { ...dependencies, fetch: async (...args) => {
    try { return await fetcher(...args); } catch (error) { fixtureError = error; throw error; }
  } });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = () => fetch(base + '/api/companion/cover', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:5173', 'X-Taleaura-Cover-Trace': traceId }, body: JSON.stringify(request) });
  try {
    assert.equal((await fetch(base + '/api/companion/status').then(r => r.json())).coversConfigured, true);
    let response = await post(); if (fixtureError) throw fixtureError; assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.model, CLOUDFLARE_IMAGE_MODEL); assert.deepEqual(result.identity, request.identity);
    assert.equal(result.image.mime, 'image/png'); assert.equal(calls.length, 2);
    for (const [failure, error] of [[429, 'chatRateLimit'], [401, 'chatCredentials'], [402, 'chatCredentials'], [403, 'chatProviderDenied'], ['html', 'chatGatewayDenied'], [500, 'coverUnavailable'], ['providerError', 'coverUnavailable'], ['invalidImage', 'coverInvalid'], ['network', 'coverUnavailable']]) {
      mode = failure; calls = []; response = await post();
      assert.equal(response.status, error === 'coverInvalid' ? 400 : 502, `status for ${failure}`); assert.deepEqual(await response.json(), { error });
      assert.equal(calls.length, 2, 'never retry or fall back to another image provider');
    }
    const ledger = JSON.parse(await readFile(join(folder, 'companion-usage.json'), 'utf8'));
    const images = ledger.calls.filter(row => row.purpose === 'cover_image');
    assert.equal(images.length, 10); assert.ok(images.every(row => row.provider === 'cloudflare' && row.cost.usd === null));
    assert.equal(ledger.totals.imagesGeneratedReported, 1);
    const journal = await readFile(join(folder, 'cover-debug.jsonl'), 'utf8');
    assert.ok(journal.includes(CLOUDFLARE_IMAGE_MODEL));
    const imageRequest = journal.trim().split(/\r?\n/).map(line => JSON.parse(line)).find(row => row.event === 'image.request');
    assert.equal(imageRequest.data.prompt, expectedPrompt.replace(/\r?\n/g, '\r\n'));
    for (const secret of ['synthetic-cloudflare-key', 'synthetic-chat-key', 'PRIVATE_BODY', 'PRIVATE_REASONING', artifact.artifacts[0].base64, accountId]) assert.ok(!journal.includes(secret));
    assert.ok(!JSON.stringify(result).includes('synthetic-'));
    assert.throws(() => decodeCloudflareImage({ success: false, result: { image: artifact.artifacts[0].base64 } }));
    await assert.rejects(createCompanionServer({ ...config, cloudflareAccountId: '../other' }, dependencies), /Account ID/);
    await assert.rejects(createCompanionServer({ ...config, imageProvider: 'arbitrary' }, dependencies), /TALEAURA_IMAGE_PROVIDER/);
    for (const incomplete of [{ ...config, cloudflareKey: '' }, { ...config, cloudflareAccountId: '' }]) {
      const disabled = await createCompanionServer(incomplete, { ...dependencies, fetch: () => { throw new Error('must not dispatch'); } });
      disabled.listen(0, '127.0.0.1'); await once(disabled, 'listening');
      try { assert.equal((await fetch(`http://127.0.0.1:${disabled.address().port}/api/companion/status`).then(r => r.json())).coversConfigured, false); }
      finally { disabled.closeAllConnections(); await new Promise(resolve => disabled.close(resolve)); }
    }
    console.log('PASS: Cloudflare FLUX.2 klein fixed endpoint, multipart wire and short visual brief; separate server-only credentials; no retry/fallback on quota/auth/network/malformed image; metadata usage with unknown cost; private logs; missing/invalid configuration (synthetic only).');
  } finally {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    assert.ok(resolve(folder).startsWith(resolve(tmpdir()) + sep)); await rm(folder, { recursive: true, force: true });
  }
}
