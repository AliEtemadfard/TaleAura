// Synthetic text and provider responses only. Never uses .env or live credentials.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { loadCover, loadCompanion } from './load-companion.mjs';
import { createCompanionServer } from './companion-server.mjs';
import { COVER_IMAGE_URL, decodeCoverImage } from './cover-provider.mjs';
import { checkCloudflareCover } from './check-cover-cloudflare.mjs';

const c = await loadCover(), chat = await loadCompanion();
const identity = { documentId: 'original-cover-book', instanceId: 'instance-1', generationId: 'generation-1', jobId: 'cover-job-1' };
const makePage = (i, text, doc = identity.documentId) => ({ documentId: doc, generationId: identity.generationId, pdfPageIndex: i, rawText: text, warnings: [], blocks: [] });
const text = 'نرگس در ایستگاه قدیمی پاکت آبی را باز کرد. ساعت خاموش بود.';
const request = c.buildCoverRequest(identity, [makePage(0, text), makePage(1, 'راز پایان کتاب در نامهٔ مادر نوشته شده بود.'), makePage(0, 'OTHER_BOOK', 'other')], 2);
assert.equal(request.sources.length, 2);
assert.ok(JSON.stringify(c.coverMessages(request)).includes('راز پایان'));
assert.ok(!JSON.stringify(request).includes('OTHER_BOOK'));
assert.deepEqual(c.validateCoverRequest(request), request);
const long = c.buildCoverRequest(identity, Array.from({ length: 100 }, (_, i) => makePage(i, text.repeat(80))), 100);
assert.equal(long.sources.length, 48); assert.equal(long.sources.at(-1).pdfPageIndex, 99);
assert.ok(long.coverage.suppliedCharacters <= 48_000 && long.coverage.suppliedCharacters < long.coverage.availableCharacters);
assert.throws(() => c.validateCoverRequest({ ...request, sources: [...request.sources, request.sources[0]] }), /coverInvalid/);
assert.throws(() => c.buildCoverRequest(identity, [makePage(0, '')], 1), /coverNoText/);
assert.equal(c.coverMatches({ ...identity, jobId: 'old' }, identity), false);
assert.equal(c.coverMatches({ ...identity, instanceId: 'deleted-instance' }, identity), false);
assert.equal(c.coverMatches({ ...identity, generationId: 'regenerated' }, identity), false);
const brief = { detailedSynopsis: 'نرگس در ایستگاه قدیمی پاکت آبی را باز می‌کند و سرنخی درباره گذشته خانواده‌اش پیدا می‌کند.', settingPeriod: 'An uncertain modern era; the excerpts do not establish a date.', setting: 'A quiet old railway station.', characters: 'Narges, the central character.', atmosphere: 'Quiet mystery and anticipation', visualMotifs: 'A blue envelope and a silent clock.', concept: 'A single blue envelope below an unlit station clock', palette: 'Muted blue, warm ivory, charcoal' };
assert.deepEqual(c.validateCoverBrief(brief, request), brief);
assert.equal(c.validateCoverBrief({ detailedSynopsis: 'A short but imperfect dossier.' }, request).detailedSynopsis, 'A short but imperfect dossier.');
assert.throws(() => c.validateCoverBrief([], request), error => error.reason === 'brief_shape');
const prompt = c.coverPrompt(brief);
assert.ok(prompt.includes(brief.detailedSynopsis) && prompt.includes(brief.settingPeriod) && prompt.includes(brief.characters) && prompt.includes(brief.atmosphere) && prompt.includes('One strong symbolic subject') && prompt.includes('No text'));
const verboseBrief = Object.fromEntries(Object.entries(brief).map(([field, value]) => [field, value + (' 🌙 ' + text).repeat(12)]));
const shortBrief = c.validateCoverBrief(verboseBrief, request);
for (const [field, limit] of Object.entries(c.COVER_BRIEF_LIMITS)) {
  assert.ok(Array.from(shortBrief[field]).length <= limit);
  assert.ok(shortBrief[field].isWellFormed(), 'do not split Unicode characters');
}
const maximumBrief = Object.fromEntries(Object.entries(c.COVER_BRIEF_LIMITS).map(([field, limit]) => [field, '🌙'.repeat(limit)]));
assert.ok(Array.from(c.coverPrompt(maximumBrief).replace(/\r?\n/g, '\r\n')).length <= c.COVER_IMAGE_PROMPT_LIMIT);
assert.equal(c.coverPrompt(verboseBrief), c.coverPrompt(shortBrief), 'legacy long briefs also produce a compact prompt');
assert.ok(c.coverPrompt(verboseBrief).includes(brief.concept));
assert.ok(!c.coverPrompt({}).includes('undefined'));
assert.deepEqual(JSON.parse(c.coverMessages(request)[1].content).maxCharacters, c.COVER_BRIEF_LIMITS);

// Whole-book cover material has no route into the ordinary K-gated request.
const state = { book: { id: identity.documentId, instanceId: identity.instanceId, pageCount: 2, reading: { K: { pdf_page_index: 1, offset: 0 }, F: { pdf_page_index: 2, offset: 0 }, V: { pdf_page_index: 1, zoom_or_fit: 'width' }, boundary_revision: 0 } }, generationId: identity.generationId,
  pages: request.sources.map(s => ({ ...makePage(s.pdfPageIndex, s.text), blocks: [{ id: 'block-' + s.id, rawStart: 0, rawEnd: Array.from(s.text).length, normalizedText: s.text }] })),
  conversation: { documentId: identity.documentId, instanceId: identity.instanceId, epoch: 'chat-1', turns: [] } };
const ordinary = chat.buildRequest(state, 'نرگس کجا بود؟', 'question');
assert.ok(!JSON.stringify(chat.modelMessages(ordinary)).includes('راز پایان'));

// Header-shaped binary is deliberately synthetic, not a genuine generated image.
const bytes = Buffer.alloc(32); Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);
const artifact = { artifacts: [{ base64: bytes.toString('base64'), finishReason: 'SUCCESS' }] };
assert.equal(decodeCoverImage(artifact).mime, 'image/png');
assert.throws(() => decodeCoverImage({ artifacts: [{ base64: Buffer.from('<svg>unsafe</svg>').toString('base64') }] }));
assert.throws(() => decodeCoverImage({ artifacts: [{ ...artifact.artifacts[0], finishReason: 'CONTENT_FILTERED' }] }));
const folder = await mkdtemp(join(tmpdir(), 'taleaura-cover-check-'));
const headers = { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:5173' };
let mode = 'ok', calls = [];
const mockFetch = async (url, options) => {
  const body = JSON.parse(options.body); calls.push({ url: String(url), body });
  if (String(url).includes('/chat/completions')) {
    assert.equal(options.headers.Authorization, 'Bearer synthetic-chat-key');
    assert.equal(body.model, 'nvidia/nemotron-3.5-super-vl-120b-a12b');
    assert.ok(body.response_format.json_schema.schema.properties.detailedSynopsis);
    assert.equal(body.response_format.json_schema.schema.required[0], 'concept');
    assert.equal(body.response_format.json_schema.schema.required.at(-1), 'detailedSynopsis');
    assert.equal(body.max_tokens, 3000);
    if (mode === 'quota') return Response.json({ error: 'private upstream detail' }, { status: 429 });
    const content = mode === 'malformed' || mode === 'truncated' ? '{' : JSON.stringify(mode === 'invalid' ? [] : mode === 'verbose' ? verboseBrief : brief);
    return Response.json({ choices: [{ finish_reason: mode === 'truncated' ? 'length' : 'stop', message: { content, reasoning: 'PRIVATE_REASONING' } }], usage: { prompt_tokens: 90, completion_tokens: 60, total_tokens: 150 } });
  }
  assert.equal(String(url), COVER_IMAGE_URL);
  assert.equal(options.headers.Authorization, 'Bearer synthetic-image-key');
  assert.equal(body.samples, 1); assert.equal(body.steps, 4); assert.equal(body.width, 1024); assert.equal(body.image, null); assert.equal('seed' in body, false);
  assert.ok(body.prompt.includes(brief.concept));
  assert.ok(Array.from(body.prompt).length <= c.COVER_IMAGE_PROMPT_LIMIT);
  if (mode === 'image422') return Response.json({ detail: [{ type: 'extra_forbidden', loc: ['body', 'seed'], msg: 'Extra inputs are not permitted', input: 'private-input-marker' }] }, { status: 422 });
  return Response.json(artifact);
};
const server = await createCompanionServer({ provider: 'nvidia', key: 'synthetic-chat-key', imageKey: 'synthetic-image-key' }, { fetch: mockFetch, usageDirectory: folder, debugDirectory: folder, coverDebugDirectory: folder });
server.listen(0, '127.0.0.1'); await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
const post = (body = request, extraHeaders = {}) => fetch(base + '/api/companion/cover', { method: 'POST', headers: { ...headers, ...extraHeaders }, body: JSON.stringify(body) });
try {
  const status = await fetch(base + '/api/companion/status').then(r => r.json());
  assert.equal(status.coversConfigured, true); assert.ok(!JSON.stringify(status).includes('synthetic-'));
  const traceId = '12345678-1234-4234-8234-123456789abc';
  const postWithTrace = () => fetch(base + '/api/companion/cover', { method: 'POST', headers: { ...headers, 'X-Taleaura-cover-trace': traceId }, body: JSON.stringify(request) });
  let response = await postWithTrace(); assert.equal(response.status, 200);
  const result = await response.json(); assert.deepEqual(result.identity, identity);
  assert.ok(!JSON.stringify(result).includes('PRIVATE_REASONING') && !JSON.stringify(result).includes('synthetic-image-key'));
  assert.equal(calls.length, 2);
  mode = 'invalid'; calls = []; response = await postWithTrace(); assert.equal(response.status, 400); assert.equal(calls.length, 1);
  mode = 'malformed'; calls = []; response = await postWithTrace(); assert.equal(response.status, 400); assert.equal(calls.length, 1);
  mode = 'quota'; calls = []; response = await postWithTrace(); assert.equal(response.status, 502); assert.deepEqual(await response.json(), { error: 'chatRateLimit' }); assert.equal(calls.length, 1);
  mode = 'image422'; calls = []; response = await postWithTrace(); assert.equal(response.status, 502); assert.deepEqual(await response.json(), { error: 'coverUnavailable' }); assert.equal(calls.length, 2);
  calls = []; response = await post({ ...request, purpose: 'ordinary_chat' }); assert.equal(response.status, 400); assert.equal(calls.length, 0);
  response = await post(request, { Origin: 'https://untrusted.example' }); assert.equal(response.status, 403); assert.equal(calls.length, 0);
  const report = (event, data) => fetch(base + '/api/companion/cover-debug', { method: 'POST', headers, body: JSON.stringify({ traceId, event, data }) });
  assert.equal((await report('client.image_decoded', { mime: 'image/png', width: 1024, height: 1024 })).status, 200);
  assert.equal((await report('client.cover_saved', { mime: 'image/png', width: 1024, height: 1024 })).status, 200);
  assert.equal((await report('client.cover_rendered', { mime: 'image/png', width: 1024, height: 1024 })).status, 200);
  assert.equal((await report('client.cover_failed', { error: 'coverInvalid', prompt: 'untrusted content' })).status, 400);
  const ledger = JSON.parse(await readFile(join(folder, 'companion-usage.json'), 'utf8'));
  assert.equal(ledger.calls.length, 7); assert.equal(ledger.totals.imagesRequested, 2); assert.equal(ledger.totals.imagesGeneratedReported, 1);
  assert.equal(ledger.calls[1].purpose, 'cover_image'); assert.equal(ledger.calls[1].cost.usd, null);
  assert.ok(!JSON.stringify(ledger).includes('نرگس') && !JSON.stringify(ledger).includes('synthetic-image-key'));
  const lines = (await readFile(join(folder, 'cover-debug.jsonl'), 'utf8')).trim().split(/\r?\n/).map(line => JSON.parse(line));
  const imageRequest = lines.find(row => row.traceId === traceId && row.event === 'image.request');
  assert.ok(imageRequest?.data.prompt.includes(brief.concept));
  assert.equal(imageRequest.data.model, 'black-forest-labs/flux.1-schnell');
  assert.ok(lines.some(row => row.traceId === traceId && row.event === 'brief.validated' && row.data.detailedSynopsis === brief.detailedSynopsis));
  const briefRequest = lines.find(row => row.traceId === traceId && row.event === 'brief.request');
  assert.ok(briefRequest.data.messages[1].content.includes(request.sources[0].text));
  assert.ok(lines.some(row => row.traceId === traceId && row.event === 'brief.response_text' && row.data.content.includes(brief.detailedSynopsis)));
  assert.ok(lines.some(row => row.traceId === traceId && row.event === 'brief.rejected' && row.data.reason === 'brief_shape'));
  assert.ok(lines.some(row => row.traceId === traceId && row.event === 'brief.rejected' && row.data.reason === 'brief_json_invalid'));
  assert.ok(lines.some(row => row.traceId === traceId && row.event === 'image.validated'));
  assert.ok(lines.some(row => row.traceId === traceId && row.event === 'job.failed' && row.data.error === 'chatRateLimit'));
  assert.ok(lines.some(row => row.traceId === traceId && row.event === 'provider.validation_error' && row.data.errors[0].field === 'body.seed' && row.data.errors[0].type === 'extra_forbidden'));
  for (const event of ['client.image_decoded', 'client.cover_saved', 'client.cover_rendered']) assert.ok(lines.some(row => row.traceId === traceId && row.event === event));
  assert.ok(!JSON.stringify(lines).includes('synthetic-image-key') && !JSON.stringify(lines).includes('synthetic-chat-key'));
  assert.ok(!JSON.stringify(lines).includes('PRIVATE_REASONING') && !JSON.stringify(lines).includes(artifact.artifacts[0].base64));
  assert.ok(!JSON.stringify(lines).includes('private-input-marker'));
  assert.ok(JSON.stringify(lines).includes('راز پایان کتاب در نامهٔ مادر'));
  mode = 'verbose'; calls = []; response = await postWithTrace(); assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).brief, shortBrief); assert.equal(calls.length, 2);
  assert.equal(calls[1].body.prompt, c.coverPrompt(shortBrief));
  mode = 'truncated'; calls = []; response = await postWithTrace(); assert.equal(response.status, 400);
  assert.equal(calls.length, 1, 'never generate an image or retry after truncated summary JSON');
  const updatedLedger = JSON.parse(await readFile(join(folder, 'companion-usage.json'), 'utf8'));
  assert.equal(updatedLedger.calls.length, 10); assert.equal(updatedLedger.calls.at(-1).validation, 'brief_truncated');
} finally {
  await new Promise(resolve => server.close(resolve)); server.closeAllConnections();
  const root = resolve(tmpdir()) + sep;
  assert.ok(resolve(folder).startsWith(root)); await rm(folder, { recursive: true, force: true });
}
console.log('PASS: whole-book sampling and separate K-gated chat; concise cover brief, Unicode field caps and short prompt for legacy/oversized output; fixed NVIDIA two-stage contract; private keys/reasoning; 422 diagnostics; no image/retry after truncation, malformed brief or quota; usage with unknown costs; exact local prompts/visible response logging excludes secrets/reasoning/image bytes; local origin guard (synthetic only).');
await checkCloudflareCover(request, brief, artifact, prompt);
console.log('NOT TESTED: live provider/model quality, actual image decode/render, IndexedDB migration and browser cancellation/cross-tab interactions.');
