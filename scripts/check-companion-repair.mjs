// Original synthetic data only. No account credentials or live inference.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createUsageLog } from './companion-usage.mjs';

export async function checkQuoteRepairs({ c, withServer, request, answerFor, headers }) {
  const directory = await mkdtemp(join(tmpdir(), 'taleaura-repair-check-'));
  assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
  const ledger = () => readFile(join(directory, 'companion-usage.json'), 'utf8').then(JSON.parse);
  const second = { ...request.passages[0], id: request.passages[0].id + '-second', text: 'لیلا نقاش است.' };
  second.rawEnd = second.rawStart + Array.from(second.text).length;
  const input = { ...request, passages: [...request.passages, second] };
  const multiSource = answerFor(input); multiSource.sentences[0].sourceIds = ['S1', 'S2'];
  const bad = { kind: 'answer', sentences: [{ text: 'کهکشان آندرومدا سفینه فضانوردان', sourceIds: [], quote: '', interpretation: false }] };
  assert.equal(c.validateAnswer({ ...multiSource, sentences: [{ ...multiSource.sentences[0], sourceIds: input.passages.map(p => p.id) }] }, input.passages).kind, 'answer');
  const fixed = { kind: 'answer', sentences: [
    { ...answerFor(input).sentences[0], sourceIds: ['S1'] },
    { text: second.text, sourceIds: ['S2'], quote: second.text, interpretation: false },
  ] };
  const wire = (output, usage) => Response.json({ choices: [{ message: { content: JSON.stringify(output) }, finish_reason: 'stop' }], usage });
  const ask = (base, traceId = randomUUID()) => fetch(base + '/api/companion/ask', { method: 'POST', headers: { ...headers, 'X-TaleAura-Debug-Id': traceId }, body: JSON.stringify(input) });
  try {
    // Reproduce incompatible citations, then repair on the SECOND correction.
    let calls = 0;
    const traceId = randomUUID();
    await withServer({ provider: 'nvidia', key: 'synthetic-key', debug: true }, { usageDirectory: directory, debugDirectory: directory, fetch: async (_url, options) => {
      calls++;
      const { messages, response_format } = JSON.parse(options.body);
      assert.deepEqual(JSON.parse(messages[1].content).quotedPassages, JSON.parse(c.modelMessages(input)[1].content).quotedPassages);
      assert.deepEqual(response_format.json_schema.schema.properties.sentences.items.properties.sourceIds.items.enum, ['S1', 'S2']);
      assert.equal(messages.length, 2); // original system/user layout; no growing rejected-answer transcript
      assert.deepEqual(messages.map(m => m.role), ['system', 'user']);
      if (calls > 1) assert.match(messages[0].content, /Relevance repair/);
      assert.ok(!JSON.stringify(messages).includes('راز_آینده'));
      return wire(calls === 3 ? fixed : bad, { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 });
    } }, async base => {
      const result = await ask(base, traceId);
      assert.equal(result.status, 200);
      assert.equal((await result.json()).answer.sentences.length, 2);
    });
    assert.equal(calls, 3);
    let saved = await ledger();
    assert.deepEqual(saved.calls.map(r => r.validation), ['rejected_overlap', 'rejected_overlap', 'accepted']);
    assert.deepEqual(saved.calls.map(r => r.purpose), ['answer', 'overlap_repair', 'overlap_repair']);
    assert.deepEqual(saved.calls.map(r => r.attempt), [1, 2, 3]);
    assert.ok(saved.calls.every(r => r.traceId === traceId && r.cost.usd === null));
    assert.equal(saved.totals.totalTokensReported, 360); assert.equal(saved.totals.unknownCostAttempts, 3);
    const events = (await readFile(join(directory, 'companion-debug.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
    assert.deepEqual(events.filter(e => e.event === 'validation.rejected').map(e => e.data.retrying), [true, true]);
    assert.equal(events.filter(e => e.event === 'model.output').length, 3);

    // Exhaustion returns one final safe error, never an unvalidated answer.
    calls = 0;
    await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { usageDirectory: directory, fetch: async () => { calls++; return wire(bad); } }, async base => {
      const response = await ask(base);
      assert.equal(response.status, 502);
      assert.deepEqual(await response.json(), { error: 'chatInvalidAnswer', reason: 'overlap' });
    });
    assert.equal(calls, 3);
    saved = await ledger(); assert.equal(saved.calls.length, 6);
    assert.ok(saved.calls.slice(-3).every(r => r.validation === 'rejected_overlap'));

    // Quotas, malformed JSON, unknown source IDs and network errors do not retry.
    for (const fixture of [() => new Response('', { status: 429 }), () => Response.json({ choices: [{ message: { content: '{broken' } }] }),
      () => wire({ kind: 'answer', sentences: [{ text: 'ناقص' }] }),
      () => { throw new Error('synthetic-network-failure'); }]) {
      calls = 0;
      await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { usageDirectory: directory, fetch: async () => { calls++; return fixture(); } }, async base => {
        assert.equal((await ask(base)).status, 502);
      });
      assert.equal(calls, 1);
    }
    saved = await ledger();
    assert.equal(saved.calls.at(-1).transport, 'failed');
    assert.equal(saved.calls.at(-1).cost.usd, null);

    // Abort and every identity invalidation stop between quote-repair attempts.
    for (const change of ['abort', 'boundaryRevision', 'generationId', 'instanceId', 'conversationEpoch', 'deletion']) {
      const controller = new AbortController(); let current = input.identity; calls = 0;
      await assert.rejects(c.askCompanion(input, async () => { calls++; return bad; }, controller.signal, async () => current, {
        overlapRepairs: 2, onOverlapRejection: async () => {
          if (change === 'abort') controller.abort();
          else if (change === 'deletion') current = null;
          else current = { ...input.identity, [change]: change === 'boundaryRevision' ? 100 : 'changed' };
        },
      }), /chatStale/);
      assert.equal(calls, 1);
    }
    // The browser's default path does not start a second HTTP retry loop.
    calls = 0;
    await assert.rejects(c.askCompanion(input, async () => { calls++; return bad; }, new AbortController().signal), e => e.reason === 'overlap');
    assert.equal(calls, 1);

    // OpenRouter-reported zero stays zero; missing usage is not invented.
    await withServer({ provider: 'openrouter', key: 'synthetic-key' }, { usageDirectory: directory, fetch: async () => wire(fixed, { prompt_tokens: 7, completion_tokens: 3, cost: 0 }) }, async base => {
      assert.equal((await ask(base)).status, 200);
    });
    saved = await ledger();
    assert.equal(saved.calls.at(-1).cost.usd, 0); assert.equal(saved.calls.at(-1).cost.status, 'provider_reported');
    assert.equal(saved.calls.at(-1).usage.totalTokens, 10);
    // Unit-check nonzero arithmetic/strict metadata allowlist without paid work.
    const store = await createUsageLog({ directory });
    const id = await store.start({ traceId: randomUUID(), attempt: 1, provider: 'openrouter', model: 'synthetic/free:free' });
    await store.response(id, 'openrouter', 200, { usage: { prompt_tokens: 4, completion_tokens: 6, cost: 0.125, secret: 'never-copy-this' }, question: 'never-copy-this' });
    await store.finish(id, { validation: 'accepted' });
    saved = await ledger(); assert.equal(saved.totals.reportedCostUsd, 0.125);
    const raw = await readFile(join(directory, 'companion-usage.json'), 'utf8');
    assert.ok(raw.includes('\n  "version"')); assert.ok(!raw.includes('never-copy-this')); assert.ok(!raw.includes(input.question));
    const restarted = await createUsageLog({ directory }); assert.equal(restarted.status(), 'enabled');
    assert.equal((await ledger()).calls.length, saved.calls.length);

    const corrupt = join(directory, 'corrupt');
    await import('node:fs/promises').then(fs => fs.mkdir(corrupt));
    await writeFile(join(corrupt, 'companion-usage.json'), '{invalid');
    const unavailable = await createUsageLog({ directory: corrupt });
    assert.equal(unavailable.status(), 'unavailable');
    assert.equal(await readFile(join(corrupt, 'companion-usage.json'), 'utf8'), '{invalid');
    // A ledger write failure does not hide an otherwise valid answer.
    await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { usageDirectory: corrupt, fetch: async () => wire(fixed) }, async base => {
      assert.equal((await ask(base)).status, 200);
    });
    console.log('PASS: two bounded overlap repairs with identical K-clipped sources; relaxed multi-source evidence; final rejection; no retry on quota/format/schema/network failures; abort/identity gates; per-attempt readable JSON token/cost ledger across restarts, unknown costs, provider-reported zero, safe writes and metadata-only persistence.');
  } finally { await rm(directory, { recursive: true, force: true }); }
}
