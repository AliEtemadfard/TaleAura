// Original synthetic Persian story and provider doubles only; no .env/inference.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { loadScene } from './load-companion.mjs';
import { createCompanionServer, NVIDIA_MODEL } from './companion-server.mjs';
import { CLOUDFLARE_IMAGE_MODEL } from './cover-provider.mjs';
import { createImageUsageLog, IMAGE_RATE } from './image-usage.mjs';
import { checkSceneStorage } from './check-scenes-storage.mjs';

const s = await loadScene(), cp = x => Array.from(x).length;
const opening = 'نرگس با پالتوی آبی کنار پنجرهٔ ایستگاه قدیمی ایستاد. نور عصر روی نیمکت افتاده بود.';
const current = 'نرگس هنوز کنار پنجرهٔ ایستگاه ایستاده بود. باران شروع شد.';
const future = 'راز_آینده چهرهٔ ناشناس و مکان پایان کتاب';
const snapshot = { book: { id: 'scene-book', instanceId: 'instance-1', pageCount: 3,
  reading: { V: { pdf_page_index: 1, zoom_or_fit: 'width' }, K: { pdf_page_index: 3, offset: 0 }, F: { pdf_page_index: 3, offset: 0 }, boundary_revision: 1 } },
  generationId: 'generation-1', conversation: { documentId: 'scene-book', instanceId: 'instance-1', epoch: 'epoch-1', turns: [] },
  pages: [opening, current, future].map((rawText, pdfPageIndex) => ({ documentId: 'scene-book', generationId: 'generation-1', pdfPageIndex, rawText, warnings: [] })) };
const library = s.emptyScenes(snapshot);
const request = s.buildSceneRequest(snapshot, library, 1, 'job-1');
assert.ok(!JSON.stringify(s.sceneMessages(request)).includes('راز_آینده'));
assert.ok(request.sources.some(x => x.pdfPageIndex === 0));
assert.equal(request.identity.contextBoundary.pdf_page_index, 2);
assert.equal(s.validateSceneRequest(request), request);
const prefix = '😀 نرگس کنار پنجره ایستاد. ';
const partial = structuredClone(snapshot);
partial.book.reading.K = { pdf_page_index: 1, offset: cp(prefix) }; partial.book.reading.boundary_generation = 'generation-1';
partial.pages[1].rawText = prefix + 'راز_داخل_صفحه';
const clipped = s.buildSceneRequest(partial, library, 1, 'partial-job');
assert.equal(clipped.sources[0].text, prefix);
assert.equal(clipped.sources[0].rawEnd, cp(prefix));
assert.ok(!JSON.stringify(clipped).includes('راز_داخل_صفحه'));
partial.book.reading.K = { pdf_page_index: 1, offset: 0 };
assert.throws(() => s.buildSceneRequest(partial, library, 1, 'x'), /sceneBoundary/);
const mixed = structuredClone(snapshot); mixed.pages.push({ ...mixed.pages[0], documentId: 'other', rawText: 'کتاب_دیگر' });
assert.ok(!JSON.stringify(s.buildSceneRequest(mixed, library, 1, 'x')).includes('کتاب_دیگر'));
const bad = structuredClone(request); bad.sources[0].rawEnd += 1;
assert.throws(() => s.validateSceneRequest(bad), /sceneInvalid/);
const plan = { decision: 'generate', reuseId: '', label: 'کنار پنجرهٔ ایستگاه', description: 'Rain outside an old railway station window, soft afternoon light. Narges stands inside.',
  sceneQuote: current, entityIds: ['narges'], sourceIds: ['S1'], entities: [{ id: 'narges', name: 'نرگس', kind: 'character', description: 'Blue coat, standing by a window. Unspecified face is an artistic continuity choice.', sourceId: 'S2', quote: opening }] };
assert.deepEqual(s.validateScenePlan(plan, request), plan);
assert.throws(() => s.validateScenePlan({ ...plan, sceneQuote: 'شاهد ساختگی' }, request), /sceneInvalid/);
assert.throws(() => s.validateScenePlan({ ...plan, entities: [{ ...plan.entities[0], quote: 'شاهد ساختگی' }] }, request), /sceneInvalid/);
assert.throws(() => s.validateScenePlan({ ...plan, reuseId: 'missing', decision: 'reuse' }, request), /sceneInvalid/);
const withMemory = { ...request, entities: plan.entities, previous: [{ id: 'asset-1', label: plan.label, description: plan.description, entityIds: ['narges'] }] };
assert.throws(() => s.validateScenePlan(plan, withMemory), /sceneInvalid/, 'first descriptions cannot be replaced');
const maximum = { ...plan, description: '🌙'.repeat(440), entityIds: ['a', 'b', 'c'], entities: ['a', 'b', 'c'].map(id => ({ id, kind: 'character', name: '🌙'.repeat(80), description: '🌙'.repeat(180) })) };
assert.ok(cp(s.scenePrompt(maximum, { entities: [] })) < 1600);
assert.ok(s.scenePrompt(plan, request).includes(plan.entities[0].description), 'full saved anchor, never truncated');
const later = { identity: { ...request.identity, contextBoundary: { pdf_page_index: 3, offset: 0 } }, pageIndex: 2 };
assert.equal(s.sceneAllowed(later, request.identity), false);
for (const field of ['documentId', 'instanceId', 'generationId', 'conversationEpoch']) assert.equal(s.sceneAllowed({ ...later, identity: { ...request.identity, [field]: 'other' } }, request.identity), false);
assert.equal(s.sceneIdentityMatches(request.identity, { ...request.identity, boundaryRevision: 2 }), false);

const folder = await mkdtemp(join(tmpdir(), 'taleaura-scenes-'));
const config = { provider: 'nvidia', key: 'synthetic-chat-secret', imageProvider: 'cloudflare', cloudflareKey: 'synthetic-image-secret', cloudflareAccountId: 'b'.repeat(32) };
const imageBytes = Buffer.alloc(32); Buffer.from([137,80,78,71,13,10,26,10]).copy(imageBytes);
let mode = 'ok', calls = [], blocked, release;
const server = await createCompanionServer(config, { usageDirectory: folder, coverDebugDirectory: folder, debugDirectory: folder,
  fetch: async (url, options) => {
    calls.push(String(url));
    if (String(url).includes('integrate.api.nvidia.com')) {
      const body = JSON.parse(options.body); assert.equal(body.model, NVIDIA_MODEL); assert.equal(body.chat_template_kwargs.enable_thinking, false);
      assert.equal(body.response_format.json_schema.name, 'reading_scene'); assert.ok(!JSON.stringify(body).includes('راز_آینده'));
      assert.equal(options.headers.Authorization, 'Bearer synthetic-chat-secret');
      if (mode === 'cancel') { release(); await blocked; }
      const output = mode === 'reuse' ? { ...plan, entities: [], decision: 'reuse', reuseId: 'asset-1' } : mode === 'none' ? { ...plan, entities: [], entityIds: [], sourceIds: [], sceneQuote: '', decision: 'none' } : plan;
      return Response.json({ choices: [{ finish_reason: mode === 'truncated' ? 'length' : 'stop', message: { content: mode === 'malformed' ? '{broken' : JSON.stringify(output), reasoning: 'PRIVATE_REASONING' } }], usage: { prompt_tokens: 40, completion_tokens: 70 } });
    }
    assert.ok(String(url).endsWith('/ai/run/' + CLOUDFLARE_IMAGE_MODEL));
    assert.equal(options.headers.Authorization, 'Bearer synthetic-image-secret'); assert.ok(options.body instanceof FormData);
    assert.deepEqual([...options.body.keys()].sort(), ['height', 'prompt', 'width']);
    const prompt = options.body.get('prompt'); assert.equal(prompt, s.scenePrompt(plan, request)); assert.ok(cp(prompt) < 1600);
    if (mode === 'quota') return Response.json({ errors: [{ message: 'PRIVATE_BODY' }] }, { status: 429 });
    if (mode === 'network') throw new Error('PRIVATE_BODY');
    return Response.json({ success: true, errors: [], result: { image: imageBytes.toString('base64') } });
  } });
server.listen(0, '127.0.0.1'); await once(server, 'listening');
const traceId = '11111111-2222-3333-4444-555555555555';
const base = `http://127.0.0.1:${server.address().port}`, headers = { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:5173', 'X-Taleaura-Debug-Id': traceId };
const post = (body = request, signal) => fetch(base + '/api/companion/scene', { method: 'POST', headers, body: JSON.stringify(body), signal });
try {
  let r = await post(); assert.equal(r.status, 200); const generated = await r.json(); assert.equal(generated.model, CLOUDFLARE_IMAGE_MODEL); assert.equal(calls.length, 2);
  r = await fetch(base + '/api/companion/image-outcome', { method: 'POST', headers, body: JSON.stringify({ traceId, event: 'decoded' }) }); assert.equal(r.status, 200);
  r = await fetch(base + '/api/companion/image-outcome', { method: 'POST', headers, body: JSON.stringify({ traceId, event: 'decoded', prompt: 'PRIVATE_BODY' }) }); assert.equal(r.status, 400);
  for (const decision of ['reuse', 'none']) { mode = decision; calls = []; r = await post(withMemory); assert.equal(r.status, 200); assert.equal((await r.json()).plan.decision, decision); assert.equal(calls.length, 1); }
  for (const failure of ['malformed', 'truncated']) { mode = failure; calls = []; r = await post(); assert.equal(r.status, 400); assert.equal((await r.json()).error, 'sceneInvalid'); assert.equal(calls.length, 1); }
  for (const failure of ['quota', 'network']) { mode = failure; calls = []; r = await post(); assert.equal(r.status, 502); assert.equal(calls.length, 2, 'no inference retry/fallback'); }
  mode = 'ok'; calls = []; r = await post({ ...request, purpose: 'whole_book_cover' }); assert.equal(r.status, 400); assert.equal(calls.length, 0);
  r = await fetch(base + '/api/companion/scene', { method: 'POST', headers: { ...headers, Origin: 'https://untrusted.invalid' }, body: JSON.stringify(request) }); assert.equal(r.status, 403);
  const usage = await fetch(base + '/api/companion/image-usage').then(r => r.json());
  assert.equal(usage.generatedToday, 1); assert.equal(usage.attemptsToday, 3); assert.equal(usage.uncertainAttemptsToday, 2);
  assert.equal(usage.actualCostUsd, null); assert.equal(usage.actualAccountRemaining, null);
  assert.equal(usage.quota.localRemainingImagesEstimate, Math.floor((10000 - 3 * IMAGE_RATE.neurons) / IMAGE_RATE.neurons));
  const rows = JSON.parse(await readFile(join(folder, 'image-usage.json'), 'utf8'));
  assert.equal(rows.calls.find(c => c.httpStatus === 429).outcome, 'failed_outcome_unknown');
  assert.ok(rows.calls.every(c => c.actualCostUsd === null));
  assert.equal(rows.calls[0].clientEvents[0].event, 'decoded');
  const restored = await createImageUsageLog({ directory: folder, provider: 'cloudflare', accountId: config.cloudflareAccountId });
  assert.equal(restored.summary().attemptsToday, 3);
  const otherAccount = await createImageUsageLog({ directory: folder, provider: 'cloudflare', accountId: 'c'.repeat(32) }); assert.equal(otherAccount.summary().attemptsToday, 0);
  const legacyFolder = join(folder, 'legacy'); await mkdir(legacyFolder);
  const old = { id: 'legacy-id', timestamp: new Date().toISOString(), purpose: 'cover_image', provider: 'cloudflare', model: IMAGE_RATE.model,
    httpStatus: 200, imagesGenerated: 1, prompt: 'PRIVATE_BODY', credentials: 'PRIVATE_BODY' };
  await writeFile(join(legacyFolder, 'companion-usage.json'), JSON.stringify({ calls: [old] }));
  const imported = await createImageUsageLog({ directory: legacyFolder, provider: 'cloudflare', accountId: config.cloudflareAccountId });
  assert.equal(imported.summary().historicalUnscopedAttemptsToday, 1);
  assert.equal(imported.summary().generatedToday, 1);
  const reimported = await createImageUsageLog({ directory: legacyFolder, provider: 'cloudflare', accountId: config.cloudflareAccountId });
  assert.equal(reimported.summary().attemptsToday, 1);
  assert.ok(!(await readFile(join(legacyFolder, 'image-usage.json'), 'utf8')).includes('PRIVATE_BODY'));
  const journal = await readFile(join(folder, 'cover-debug.jsonl'), 'utf8');
  for (const forbidden of [opening, current, plan.description, 'PRIVATE_REASONING', 'PRIVATE_BODY', config.key, config.cloudflareKey, config.cloudflareAccountId, imageBytes.toString('base64')]) {
    assert.ok(!JSON.stringify(rows).includes(forbidden)); assert.ok(!journal.includes(forbidden));
  }
  // Delayed model completion after client disconnect must never dispatch image.
  mode = 'cancel'; calls = []; let unblock; blocked = new Promise(resolve => { unblock = resolve; });
  const reached = new Promise(resolve => { release = resolve; }); const controller = new AbortController();
  const pending = post(request, controller.signal).catch(() => null); await reached; controller.abort(); await pending;
  // Wait for the loopback disconnect to reach the server, not a model retry.
  await new Promise(resolve => setTimeout(resolve, 30)); unblock(); await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(calls.length, 1);
  await checkSceneStorage(s, snapshot, request, generated);
  console.log('PASS: scene K/view/Unicode envelopes, opening context, source-backed frozen visual anchors, generation/reuse/none, multipart fixed providers, malformed/truncated stop, quota/network no retry, cancellation, private metadata and scoped quota ledger, atomic storage guards (synthetic IDB double).');
} finally {
  server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  assert.ok(resolve(folder).startsWith(resolve(tmpdir()) + sep) && resolve(folder).includes('taleaura-scenes-'));
  await rm(folder, { recursive: true, force: true });
}
