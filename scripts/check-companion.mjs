// Synthetic fixtures/provider doubles ONLY; no live inference, files or personal text.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { loadCompanion } from './load-companion.mjs';
import { createCompanionServer, NVIDIA_MODEL } from './companion-server.mjs';
import { checkDebugLog } from './check-companion-debug.mjs';
import { checkQuoteRepairs } from './check-companion-repair.mjs';
import { checkOverlap } from './check-companion-overlap.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const c = await loadCompanion();
const cp = text => Array.from(text).length;
function page(index, text, doc = 'original-test-book') {
  return { documentId: doc, generationId: 'generation-1', pdfPageIndex: index, rawText: text, warnings: [], printedPageLabel: index ? String(index + 20) : null,
    blocks: [{ id: `${doc}:generation-1:p${index}:b0`, rawStart: 0, rawEnd: cp(text), normalizedText: text }] };
}
const first = page(0, 'لیلا کنار پنجره نشست. پاکت هنوز بسته بود.');
const future = page(1, 'راز_آینده فقط در صفحه بعد نوشته شده است.');
const book = { id: first.documentId, instanceId: 'instance-1', pageCount: 3,
  reading: { V: { pdf_page_index: 2, zoom_or_fit: 'width' }, K: { pdf_page_index: 1, offset: 0 }, F: { pdf_page_index: 3, offset: 0 }, boundary_revision: 4 } };
const snapshot = { book, generationId: first.generationId, pages: [first, future, page(0, 'کتاب_دیگر', 'different-book')],
  conversation: { documentId: book.id, instanceId: book.instanceId, epoch: 'chat-epoch', turns: [] } };
const request = c.buildRequest(snapshot, 'لیلا کجا نشست؟', 'question');
const answerFor = r => ({ kind: 'answer', sentences: [{ text: 'لیلا کنار پنجره نشست.', sourceIds: [r.passages[0].id], quote: 'لیلا کنار پنجره نشست.', interpretation: false }] });
let providerCalls = 0;
const mockProvider = async messages => {
  providerCalls++;
  const prompt = JSON.stringify(messages);
  assert.ok(!prompt.includes('راز_آینده')); assert.ok(!prompt.includes('کتاب_دیگر'));
  assert.ok(!prompt.includes('filename')); assert.ok(!prompt.includes('zoom_or_fit'));
  return answerFor(request);
};
await c.askCompanion(request, mockProvider, new AbortController().signal);
assert.equal(providerCalls, 1);
assert.ok(request.passages.every(p => p.pdfPageIndex === 0));
assert.throws(() => c.buildRequest(snapshot, 'این را توضیح بده', 'passage', { generationId: 'generation-1', pdfPageIndex: 1, rawStart: 0, rawEnd: 10 }), /chatSelectionOutside/);

// A secret immediately after a mid-block raw boundary, including an astral code point.
const prefix = '😀 ليلا کنار پنجره نشست. ';
const partial = structuredClone(snapshot);
partial.pages = [page(0, prefix + 'راز_داخل_همان_بخش')];
partial.book.reading.K = { pdf_page_index: 0, offset: cp(prefix) };
partial.book.reading.boundary_generation = 'generation-1';
const partialRequest = c.buildRequest(partial, 'لیلا و راز', 'question');
assert.ok(!JSON.stringify(c.modelMessages(partialRequest)).includes('راز_داخل_همان_بخش'));
assert.equal(partialRequest.passages[0].rawEnd, cp(prefix));
delete partial.book.reading.boundary_generation;
assert.throws(() => c.buildRequest(partial, 'لیلا', 'question'), /chatBoundaryError/);

// Rewinding hides the entire later turn, including its question and quotation.
const earlyTurn = { id: 'early', request: request.identity, question: request.question, answer: answerFor(request), passages: request.passages };
const laterTurn = { ...earlyTurn, id: 'late', request: { ...request.identity, boundary: { pdf_page_index: 2, offset: 0 } }, question: 'نشت_تاریخچه', answer: { kind: 'unsupported', sentences: [] } };
snapshot.conversation.turns = [earlyTurn, laterTurn];
const rewound = c.buildRequest(snapshot, 'آن شخصیت؟', 'question');
assert.equal(rewound.history.length, 1);
assert.ok(!JSON.stringify(c.modelMessages(rewound)).includes('نشت_تاریخچه'));
assert.equal(c.turnAllowed(laterTurn, request.identity), false);
assert.throws(() => c.validateRequest({ ...rewound, history: [{ question: 'x', answer: laterTurn.answer, request: laterTurn.request }] }), /chatInvalidRequest/);

assert.deepEqual(c.validateAnswer(answerFor(request), request.passages), answerFor(request));
const invented = answerFor(request); invented.sentences[0].sourceIds = ['invented'];
assert.deepEqual(c.validateAnswer(invented, request.passages).sentences[0].sourceIds, [request.passages[0].id]);
const badQuote = answerFor(request); badQuote.sentences[0].quote = 'جمله‌ای که در متن وجود ندارد';
assert.equal(c.validateAnswer(badQuote, request.passages).sentences[0].quote, '');
assert.equal(c.validateAnswer(badQuote, request.passages).sentences[0].overlap, 'words');
const unrelated = { kind: 'answer', sentences: [{ text: 'کهکشان آندرومدا سفینه فضانوردان', sourceIds: [], quote: '', interpretation: false }] };
assert.throws(() => c.validateAnswer(unrelated, request.passages), e => e.reason === 'overlap');
assert.throws(() => c.validateAnswer({ kind: 'answer', sentences: [null] }, request.passages), e => e.reason === 'schema');

// Equivalent PDF typography is resolved through code-point source maps, not
// fuzzy text repair. The displayed/saved quote is the exact ORIGINAL substring.
function quoteCase(raw, quote) {
  const source = { ...request.passages[0], text: raw, rawStart: 40, rawEnd: 40 + cp(raw) };
  const answer = { kind: 'answer', sentences: [{ ...answerFor(request).sentences[0], sourceIds: [source.id], quote }] };
  return { source, answer, validate: () => c.validateAnswer(answer, [source]) };
}
for (const [raw, quote, expected] of [
  ['😀 ليلا\r\nكنار   كلبه نشست.', 'لیلا کنار کلبه نشست.', 'ليلا\r\nكنار   كلبه نشست.'],
  ['پیش‌گفتار. ﻻله کنار پنجره نشست.', 'لاله کنار پنجره نشست.', 'ﻻله کنار پنجره نشست.'],
  ['لیلا\n\nکنار\tپنجره نشست.', 'لیلا کنار پنجره نشست.', 'لیلا\n\nکنار\tپنجره نشست.'],
]) {
  const fixture = quoteCase(raw, quote), canonical = fixture.validate();
  assert.equal(canonical.sentences[0].quote, expected);
  assert.ok(raw.includes(canonical.sentences[0].quote));
  assert.deepEqual(c.validateAnswer(canonical, [fixture.source]), canonical);
  assert.equal(fixture.source.text, raw);
}
for (const [raw, quote] of [
  ['لیلا کنار پنجره نشست.', 'لیلا کنار در نشست.'], // a changed fact
  ['شمارهٔ اتاق ۱۲ بود.', 'شمارهٔ اتاق ۱۳ بود.'], // changed digits
  ['ليلا کنار پنجره نشست. سپس ليلا کنار پنجره نشست.', 'لیلا کنار پنجره نشست.'], // ambiguous normalized span
  ['ﻻم به باغ رفت.', 'ام به باغ رفت.'], // cannot take half of a ligature
  ['ليلا کنار پنجره نشست.', 'لیلا کنار پنجره نشست. راز آینده'], // absent suffix / outside supplied text
  ['می‌رود کنار پنجره.', 'میرود کنار پنجره.'], // ZWNJ is not discarded
]) {
  const test = quoteCase(raw, quote);
  try { const result = test.validate(); assert.ok(!result.sentences[0].quote || raw.includes(result.sentences[0].quote)); }
  catch (error) { assert.equal(error.reason, 'overlap'); }
}
const multiVariant = quoteCase('ليلا کنار پنجره نشست.', 'لیلا کنار پنجره نشست.');
const otherVariant = { ...multiVariant.source, id: 'second-source', text: 'لیلا\nکنار پنجره نشست.' };
multiVariant.answer.sentences[0].sourceIds.push(otherVariant.id);
assert.ok(c.validateAnswer(multiVariant.answer, [multiVariant.source, otherVariant]).sentences[0].quote);

// Compact model IDs resolve to original source spans; unknown aliases still fail.
const wire = JSON.parse(c.modelMessages(request)[1].content);
assert.equal(wire.quotedPassages[0].id, 'S1');
assert.equal(wire.quotedPassages[0].pdfPage, 1);
assert.equal(wire.readerPosition.viewedPdfPage, 3);
assert.equal(wire.readerPosition.confirmedWholePages, 1);
const shortAnswer = answerFor(request); shortAnswer.sentences[0].sourceIds = ['S1'];
assert.deepEqual(await c.askCompanion(request, async () => shortAnswer, new AbortController().signal), answerFor(request));
const unknownAlias = answerFor(request); unknownAlias.sentences[0].sourceIds = ['S999'];
assert.deepEqual((await c.askCompanion(request, async () => unknownAlias, new AbortController().signal)).sentences[0].sourceIds, [request.passages[0].id]);

// Book memory survives chat truncation/serialization, but not an ineligible epoch,
// source mutation, different book, regenerated extraction or lowered K.
const memoryTurn = { ...earlyTurn, createdAt: 1, coverage: request.coverage, mode: 'question' };
let saved = c.rememberTurn({ ...snapshot.conversation, turns: [], memory: [] }, memoryTurn);
assert.equal(saved.memory.length, 1);
saved = c.rememberTurn(saved, { ...memoryTurn, id: 'duplicate' });
assert.equal(saved.memory.length, 1);
const interpretation = structuredClone(memoryTurn); interpretation.id = 'interpretation'; interpretation.answer.sentences[0].interpretation = true;
assert.equal(c.rememberTurn(saved, interpretation).memory.length, 1);
for (let i = 0; i < 105; i++) saved = c.rememberTurn(saved, { ...memoryTurn, id: `later-${i}`, answer: { kind: 'unsupported', sentences: [] } });
assert.equal(saved.turns.length, 100);
assert.ok(!saved.turns.some(t => t.id === memoryTurn.id));
assert.equal(saved.memory.length, 1);
const restored = { ...snapshot, conversation: JSON.parse(JSON.stringify(saved)) };
const remembered = c.buildRequest(restored, request.question, 'question');
assert.equal(remembered.memory.length, 1);
assert.ok(remembered.memory[0].sourceIds.every(id => remembered.passages.some(p => p.id === id)));
assert.equal(JSON.parse(c.modelMessages(remembered)[1].content).savedMemory[0].sourceIds[0], 'S1');
for (const identity of [
  { ...request.identity, documentId: 'different-book' },
  { ...request.identity, instanceId: 'replacement-book' },
  { ...request.identity, generationId: 'regenerated' },
  { ...request.identity, conversationEpoch: 'cleared' },
  { ...request.identity, boundary: { pdf_page_index: 0, offset: 2 } },
]) assert.equal(c.memoryAllowed(saved.memory[0], identity), false);
assert.throws(() => c.rememberTurn({ ...saved, epoch: 'cleared' }, memoryTurn), /chatStale/);
const changedSource = structuredClone(restored); changedSource.pages[0].rawText = 'متن جایگزین';
assert.equal(c.buildRequest(changedSource, request.question, 'question').memory.length, 0);
const invalidMemory = structuredClone(remembered); invalidMemory.memory[0].sourceIds = ['unknown'];
assert.throws(() => c.validateRequest(invalidMemory), /chatInvalidRequest/);
const freshConversation = { ...saved, epoch: 'cleared', turns: [], memory: [] };
assert.equal(c.buildRequest({ ...snapshot, conversation: freshConversation }, request.question, 'question').memory.length, 0);
const invalidView = { ...request, viewPageIndex: -1 };
assert.throws(() => c.validateRequest(invalidView), /chatInvalidRequest/);
assert.deepEqual(c.validateAnswer({ kind: 'boundary', sentences: [{ text: 'untrusted spoiler' }] }, request.passages), { kind: 'boundary', sentences: [] });
const invalidPassage = structuredClone(request); invalidPassage.passages[0].pdfPageIndex = 1;
assert.throws(() => c.validateRequest(invalidPassage), /chatInvalidRequest/);

// Real delivery guard with deferred mock completion: book, boundary, generation,
// clear-chat epoch and deletion change while a request is running.
for (const changed of [
  { ...request.identity, documentId: 'other-book' },
  { ...request.identity, boundaryRevision: 5 },
  { ...request.identity, generationId: 'generation-2' },
  { ...request.identity, conversationEpoch: 'cleared' }, null,
]) {
  let release;
  const pending = c.askCompanion(request, () => new Promise(resolve => { release = resolve; }), new AbortController().signal, async () => changed);
  release(answerFor(request));
  await assert.rejects(pending, /chatStale/);
}
const aborted = new AbortController(); aborted.abort();
await assert.rejects(c.askCompanion(request, mockProvider, aborted.signal), /chatStale/);

const long = structuredClone(snapshot);
long.pages = Array.from({ length: 3 }, (_, i) => page(i, 'متن مجاز. '.repeat(700)));
long.book.reading.K = { pdf_page_index: 3, offset: 0 };
const summary = c.buildRequest(long, 'خلاصه کن', 'summary');
assert.ok(summary.coverage.limited); assert.ok(summary.coverage.selectedCharacters <= 8000);
assert.equal(summary.passages.at(-1).pdfPageIndex, 2);
// Viewed-page ranking applies only after K clipping, including generic questions.
const viewed = structuredClone(long); viewed.book.reading.V.pdf_page_index = 0;
const generic = c.buildRequest(viewed, '؟', 'question');
assert.equal(generic.passages[0].pdfPageIndex, 0);
viewed.book.reading.V.pdf_page_index = 2; viewed.book.reading.K.pdf_page_index = 1;
assert.ok(c.buildRequest(viewed, '؟', 'question').passages.every(p => p.pdfPageIndex === 0));
// Memory cannot crowd an explicitly selected source out of the evidence budget.
const selectedEnd = c.retrieve(long, '؟', 'passage', { generationId: long.generationId, pdfPageIndex: 2, rawStart: 0, rawEnd: 100 }, c.retrieve(long, '؟', 'question').passages.map(p => p.id));
assert.ok(selectedEnd.passages.some(p => p.pdfPageIndex === 2 && p.rawStart === 0));

// Exercise the actual HTTP service boundary, still with a labelled test double.
async function withServer(config, dependencies, work) {
  const usageDirectory = await mkdtemp(join(tmpdir(), 'taleaura-usage-check-'));
  assert.ok(resolve(usageDirectory).startsWith(resolve(tmpdir()) + sep));
  const server = await createCompanionServer(config, { ...dependencies, usageDirectory: dependencies.usageDirectory || usageDirectory });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await work(base); } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await rm(usageDirectory, { recursive: true, force: true }); }
}
const headers = { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:5173' };
await withServer({}, {}, async base => {
  assert.equal((await (await fetch(base + '/api/companion/status')).json()).configured, false);
  assert.equal((await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).status, 503);
});
await withServer({ model: 'synthetic-provider-double' }, { provider: mockProvider }, async base => {
  const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) });
  assert.equal(response.status, 200);
  const result = await response.json(); assert.ok(c.sameRequest(result.identity, request.identity));
  assert.deepEqual(result.answer, answerFor(request));
  assert.equal((await fetch(base + '/api/companion/ask', { method: 'POST', headers: { ...headers, Origin: 'https://untrusted.invalid' }, body: JSON.stringify(request) })).status, 403);
});
// Test the real remote adapter's HTTP envelope with fake fetch, never the network.
await assert.rejects(createCompanionServer({ provider: 'openrouter', key: 'synthetic-key', model: 'paid/model' }), /:free model/);
await assert.rejects(createCompanionServer({ provider: 'other' }), /Choose nvidia, openrouter or ollama/);
await withServer({ provider: 'openrouter', key: 'synthetic-key' }, { fetch: async (url, options) => {
  assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(options.headers.Authorization, 'Bearer synthetic-key');
  assert.equal(options.redirect, 'error');
  assert.equal(options.dispatcher, undefined);
  const body = JSON.parse(options.body);
  assert.equal(body.model, 'openrouter/free');
  assert.deepEqual(body.response_format, { type: 'json_object' });
  assert.deepEqual(body.provider.max_price, { prompt: 0, completion: 0 });
  assert.equal(body.provider.data_collection, 'deny');
  assert.equal(body.provider.require_parameters, true);
  assert.equal(body.models, undefined); assert.equal(body.plugins, undefined);
  assert.ok(!JSON.stringify(body).includes('راز_آینده'));
  return Response.json({ choices: [{ message: { content: JSON.stringify(answerFor(request)) } }] });
} }, async base => {
  const status = await (await fetch(base + '/api/companion/status')).json();
  assert.deepEqual(status, { service: 'taleaura-companion', configured: true, provider: 'openrouter', model: 'openrouter/free', coversConfigured: false });
  assert.ok(!JSON.stringify(status).includes('synthetic-key'));
  const result = await (await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).json();
  assert.deepEqual(result.answer, answerFor(request));
});
await withServer({ provider: 'openrouter', key: 'synthetic-key', model: 'synthetic/free-model:free' }, { fetch: async () => new Response('', { status: 429 }) }, async base => {
  const result = await (await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).json();
  assert.equal(result.error, 'chatRateLimit');
});
await assert.rejects(createCompanionServer({ provider: 'nvidia', model: 'bad\nmodel' }), /valid NVIDIA model ID/);
await assert.rejects(createCompanionServer({ provider: 'openrouter', key: 'nvapi-synthetic-key' }), /NVIDIA keys require/);
await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { fetch: async (url, options) => {
  assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions');
  assert.equal(options.headers.Authorization, 'Bearer synthetic-key');
  const body = JSON.parse(options.body);
  assert.equal(body.model, NVIDIA_MODEL); assert.equal(body.stream, false);
  assert.equal(body.chat_template_kwargs.enable_thinking, false);
  assert.equal(body.response_format.type, 'json_schema');
  assert.equal(body.response_format.json_schema.strict, true);
  const schema = body.response_format.json_schema.schema;
  assert.deepEqual(schema.required, ['kind', 'sentences']);
  assert.deepEqual(schema.properties.kind.enum, ['answer', 'clarify', 'unsupported', 'boundary']);
  assert.deepEqual(schema.properties.sentences.items.required, ['text', 'sourceIds', 'quote', 'interpretation']);
  assert.deepEqual(schema.properties.sentences.items.properties.sourceIds.items.enum, ['S1']);
  assert.equal(schema.additionalProperties, false);
  assert.equal(body.provider, undefined); assert.equal(body.plugins, undefined); assert.equal(body.tools, undefined);
  assert.ok(!JSON.stringify(body).includes('راز_آینده'));
  return Response.json({ choices: [{ message: { content: JSON.stringify(answerFor(request)), reasoning_content: 'Never forward private reasoning' }, finish_reason: 'stop' }] });
} }, async base => {
  const status = await (await fetch(base + '/api/companion/status')).json();
  assert.deepEqual(status, { service: 'taleaura-companion', configured: true, provider: 'nvidia', model: NVIDIA_MODEL, coversConfigured: false });
  const result = await (await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).json();
  assert.deepEqual(result.answer, answerFor(request));
  assert.ok(!JSON.stringify(result).includes('Never forward private reasoning'));
});
for (const [status, error] of [[401, 'chatCredentials'], [403, 'chatProviderDenied'], [404, 'chatModelUnavailable'], [429, 'chatRateLimit']]) {
  await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { fetch: async () => new Response('private upstream error must never be shown', { status }) }, async base => {
    const result = await (await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).json();
    assert.equal(result.error, error); assert.ok(!JSON.stringify(result).includes('private upstream'));
  });
}
await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { fetch: async () => new Response('<html>private gateway detail</html>', { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8' } }) }, async base => {
  const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'chatGatewayDenied' });
});
await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { fetch: async () => Response.json({ detail: 'private API authorization detail' }, { status: 403 }) }, async base => {
  const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'chatProviderDenied' });
});
for (const choice of [
  { message: { content: 'not valid JSON' }, finish_reason: 'stop' },
  { message: { content: '{}' }, finish_reason: 'stop' },
  { message: { content: JSON.stringify({ kind: 'answer', sentences: [{ text: 'synthetic malformed sentence' }] }) }, finish_reason: 'stop' },
  { message: { content: JSON.stringify(answerFor(request)) }, finish_reason: 'length' },
]) {
  await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { fetch: async () => Response.json({ choices: [choice] }) }, async base => {
    const result = await (await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).json();
    assert.equal(result.error, 'chatInvalidAnswer'); assert.equal(result.answer, undefined);
    assert.equal(result.reason, choice.finish_reason === 'length' ? 'truncated' : choice.message.content === 'not valid JSON' ? 'format' : 'schema');
  });
}
await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { provider: async () => unrelated }, async base => {
  const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'chatInvalidAnswer', reason: 'overlap' });
});
const spacedRequest = structuredClone(request);
spacedRequest.passages[0].text = 'ليلا\nکنار پنجره نشست.';
spacedRequest.passages[0].rawEnd = spacedRequest.passages[0].rawStart + cp(spacedRequest.passages[0].text);
await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { provider: async () => shortAnswer }, async base => {
  const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(spacedRequest) });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.answer.sentences[0].quote, spacedRequest.passages[0].text);
});
// Non-matching names are ordinary conversation outcomes, never raw model text.
await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { fetch: async (_url, options) => {
  assert.equal(JSON.parse(options.body).response_format.type, 'json_schema');
  return Response.json({ choices: [{ message: { content: JSON.stringify({ kind: 'clarify', sentences: [] }) }, finish_reason: 'stop' }] });
} }, async base => {
  const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify({ ...request, question: 'شخصیت kharazov در بخش خوانده‌شده کیست؟' }) });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).answer, { kind: 'clarify', sentences: [] });
});

// Query-only cross-script ranking finds an eligible Persian spelling even when
// common words match many earlier pages. It never uses the unread occurrence.
const crossScript = structuredClone(snapshot);
crossScript.book.pageCount = 20;
crossScript.book.reading.K = { pdf_page_index: 20, offset: 0 };
crossScript.book.reading.V.pdf_page_index = 19;
crossScript.book.reading.V.pdf_page_index = 19;
crossScript.conversation = { ...crossScript.conversation, turns: [], memory: [] };
crossScript.pages = Array.from({ length: 20 }, (_, i) => page(i, 'شخصیت دیگری در بخش خوانده‌شده نشسته بود.'));
crossScript.pages[17] = page(17, 'خارازوف نگهبان باغ بود و هر صبح در را باز می‌کرد.');
const crossQuestion = 'شخصیت kharazov در بخش خوانده‌شده کیست؟';
const crossRequest = c.buildRequest(crossScript, crossQuestion, 'question');
assert.ok(crossRequest.passages.some(p => p.pdfPageIndex === 17));
const crowdedMemorySources = crossScript.pages.slice(0, 12).map(p => `${p.blocks[0].id}:r0-${cp(p.rawText)}`);
assert.ok(c.retrieve(crossScript, crossQuestion, 'question', undefined, crowdedMemorySources).passages.some(p => p.pdfPageIndex === 17));
assert.equal(crossScript.pages[17].rawText, 'خارازوف نگهبان باغ بود و هر صبح در را باز می‌کرد.');
crossScript.book.reading.K = { pdf_page_index: 10, offset: 0 };
const beforeName = c.buildRequest(crossScript, crossQuestion, 'question');
assert.ok(beforeName.passages.every(p => p.pdfPageIndex < 10));
assert.ok(!JSON.stringify(c.modelMessages(beforeName)).includes('خارازوف'));
// A configured proxy changes transport only, never the provider URL or payload.
for (const proxy of ['socks5://127.0.0.1:9', 'http://127.0.0.1:9/private', 'http://127.0.0.1:9/?secret=hidden']) {
  await assert.rejects(createCompanionServer({ provider: 'nvidia', key: 'synthetic-key', proxy }), /^Error: Use an HTTP\(S\) proxy origin in TALEAURA_HTTPS_PROXY$/);
}
await withServer({ provider: 'nvidia', key: 'synthetic-key', proxy: 'http://127.0.0.1:9' }, { fetch: async (url, options) => {
  assert.ok(options.dispatcher);
  assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions');
  assert.equal(options.headers.Authorization, 'Bearer synthetic-key');
  assert.equal(JSON.parse(options.body).model, NVIDIA_MODEL);
  return Response.json({ choices: [{ message: { content: JSON.stringify(answerFor(request)) } }] });
} }, async base => {
  const status = await (await fetch(base + '/api/companion/status')).json();
  assert.deepEqual(status, { service: 'taleaura-companion', configured: true, provider: 'nvidia', model: NVIDIA_MODEL, coversConfigured: false });
  const result = await (await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).json();
  assert.deepEqual(result.answer, answerFor(request));
});
await withServer({ provider: 'ollama', model: 'synthetic-local', proxy: 'http://127.0.0.1:9' }, { fetch: async (url, options) => {
  assert.equal(new URL(url).hostname, '127.0.0.1');
  assert.equal(options.dispatcher, undefined);
  return Response.json({ message: { content: JSON.stringify(answerFor(request)) } });
} }, async base => {
  const result = await (await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).json();
  assert.deepEqual(result.answer, answerFor(request));
});
// Real local CONNECT rejection: no TLS/provider call, leaked key or direct retry.
let tunnels = 0;
const proxyServer = createServer();
proxyServer.on('connect', (req, socket) => {
  tunnels++;
  assert.equal(req.url, 'integrate.api.nvidia.com:443');
  assert.ok(!JSON.stringify(req.headers).includes('synthetic-key'));
  socket.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
});
proxyServer.listen(0, '127.0.0.1'); await once(proxyServer, 'listening');
try {
  await withServer({ provider: 'nvidia', key: 'synthetic-key', proxy: `http://127.0.0.1:${proxyServer.address().port}` }, {}, async base => {
    const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request), signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: 'chatUnavailable' });
    assert.equal(tunnels, 1);
  });
} finally { await new Promise(resolve => proxyServer.close(resolve)); }
console.log('PASS: K/source/history/delivery guards; bounded context; local HTTP relay; NVIDIA exact-model/non-thinking JSON adapter and private-reasoning exclusion; free-only OpenRouter; missing config, wrong-provider key, credential/API-permission/HTML-gateway/model/quota and origin errors (synthetic provider/fetch only).');
console.log('PASS: remote-only explicit proxy; private status; local Ollama bypass; invalid proxy rejection; local CONNECT failure without credentials or direct fallback.');
console.log('PASS: persisted per-book source-linked memory across chat truncation/JSON restore; memory/source/epoch/K gates; viewed page context; short citation IDs mapped to canonical spans; invalid format/source/quote reasons.');
console.log('PASS: NVIDIA required JSON schema and source-ID allowlist; malformed fields still rejected; unknown Latin name yields a normal clarification; K-clipped Latin/Persian name ranking preserves raw sources.');
console.log('PASS: mapped Persian/Arabic typography and PDF whitespace quotations restore exact original spans; astral/ligature mapping; invalid evidence never displayed as a quotation; overlap fallback and related multi-source answers accepted; unrelated responses withheld.');
await checkDebugLog({ withServer, request, answerFor, headers });
await checkQuoteRepairs({ c, withServer, request, answerFor, headers });
await checkOverlap({ c, withServer, snapshot, request, answerFor, headers });
console.log('NOT TESTED: live model quality, browser UI/RTL/LTR/navigation, IndexedDB migration/persistence and cross-tab races. No paid or live provider call was made.');
