// Private content logging is exercised with original synthetic data ONLY.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';

export async function checkDebugLog({ withServer, request, answerFor, headers }) {
  const directory = await mkdtemp(join(tmpdir(), 'taleaura-debug-check-'));
  // Check the resolved target before the recursive cleanup below on Windows.
  assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
  const file = join(directory, 'companion-debug.jsonl');
  const records = async traceId => (await readFile(file, 'utf8')).trim().split('\n').map(line => JSON.parse(line)).filter(event => !traceId || event.traceId === traceId);
  const key = 'synthetic-private-key-not-a-real-credential';
  const traceId = randomUUID();
  try {
    await withServer({ provider: 'nvidia', key, debug: true }, { debugDirectory: directory, fetch: async (_url, options) => {
      assert.equal(options.headers.Authorization, `Bearer ${key}`);
      return Response.json({ choices: [{ message: { content: JSON.stringify(answerFor(request)), reasoning_content: 'Synthetic private reasoning must be redacted' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 20 }, echo: key });
    } }, async base => {
      assert.equal((await (await fetch(base + '/api/companion/status')).json()).debugLog, 'enabled');
      const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers: { ...headers, 'X-TaleAura-Debug-Id': traceId }, body: JSON.stringify({ ...request, question: request.question + ' ' + key }) });
      assert.equal(response.status, 200);
      const ui = await fetch(base + '/api/companion/debug', { method: 'POST', headers, body: JSON.stringify({ traceId, event: 'ui.rendered', data: { text: 'پاسخ آزمایشیِ نمایش‌داده‌شده', Authorization: `Bearer ${key}` } }) });
      assert.equal(ui.status, 200);
      assert.equal((await fetch(base + '/api/companion/debug', { method: 'POST', headers: { ...headers, Origin: 'https://untrusted.invalid' }, body: '{}' })).status, 403);
      assert.equal((await fetch(base + '/api/companion/debug', { method: 'POST', headers, body: JSON.stringify({ traceId: 'invalid', event: 'ui.rendered' }) })).status, 400);
      assert.equal((await fetch(base + '/api/companion/debug', { method: 'POST', headers, body: JSON.stringify({ traceId, event: 'provider.request' }) })).status, 400);
    });
    const journal = await readFile(file, 'utf8'), events = await records(traceId);
    assert.ok(!journal.includes(key)); assert.ok(!journal.includes('Synthetic private reasoning'));
    assert.ok(!journal.includes('راز_آینده'));
    assert.ok(journal.includes('[REDACTED]'));
    assert.equal(events.find(e => e.event === 'provider.request').data.body.model, 'nvidia/nemotron-3.5-super-vl-120b-a12b');
    assert.equal(events.find(e => e.event === 'provider.request').data.body.chat_template_kwargs.enable_thinking, false);
    assert.equal(events.find(e => e.event === 'provider.response_body').data.body.usage.completion_tokens, 20);
    assert.equal(events.find(e => e.event === 'model.output').data.output.kind, 'answer');
    assert.equal(events.find(e => e.event === 'validation.accepted').data.answer.kind, 'answer');
    assert.equal(events.find(e => e.event === 'ui.rendered').data.text, 'پاسخ آزمایشیِ نمایش‌داده‌شده');
    assert.ok(events.every(e => e.sessionId && e.timestamp && Number.isInteger(e.sequence)));

    for (const [content, reason] of [
      ['not valid JSON', 'format'],
      [JSON.stringify({ kind: 'answer', sentences: [{ text: 'ادعای آزمایشی', sourceIds: ['S1'], quote: 'این جمله در منبع نیست', interpretation: false }] }), 'overlap'],
    ]) {
      const failureId = randomUUID();
      await withServer({ provider: 'nvidia', key, debug: true }, { debugDirectory: directory, fetch: async () => Response.json({ choices: [{ message: { content }, finish_reason: 'stop' }] }) }, async base => {
        const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers: { ...headers, 'X-TaleAura-Debug-Id': failureId }, body: JSON.stringify(request) });
        assert.equal(response.status, 502);
        const result = await response.json(); assert.equal(result.reason, reason); assert.equal(result.answer, undefined);
      });
      const failed = await records(failureId);
      assert.equal(failed.find(e => e.event === 'provider.response_body').data.body.choices[0].message.content, content);
      assert.equal(failed.find(e => e.event === 'relay.rejected').data.reason, reason);
      assert.ok(!failed.some(e => e.event === 'validation.accepted'));
    }

    const gatewayId = randomUUID();
    await withServer({ provider: 'nvidia', key, debug: true }, { debugDirectory: directory, fetch: async () => new Response('<html>Synthetic gateway rejection</html>', { status: 403, headers: { 'Content-Type': 'text/html' } }) }, async base => {
      const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers: { ...headers, 'X-TaleAura-Debug-Id': gatewayId }, body: JSON.stringify(request) });
      assert.deepEqual(await response.json(), { error: 'chatGatewayDenied' });
    });
    assert.equal((await records(gatewayId)).find(e => e.event === 'provider.response_body').data.body.rawText, '<html>Synthetic gateway rejection</html>');

    const oversizedId = randomUUID();
    await withServer({ provider: 'nvidia', key, debug: true }, { debugDirectory: directory, fetch: async () => new Response('x'.repeat(66_000), { headers: { 'Content-Type': 'application/json' } }) }, async base => {
      const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers: { ...headers, 'X-TaleAura-Debug-Id': oversizedId }, body: JSON.stringify(request) });
      assert.equal(response.status, 502);
    });
    const partial = (await records(oversizedId)).find(e => e.event === 'provider.response_body');
    assert.equal(partial.data.complete, false);
    assert.equal(partial.data.body.rawText.length, 64_000);

    const disabled = join(directory, 'disabled');
    await withServer({ provider: 'nvidia', key }, { debugDirectory: disabled, provider: async () => answerFor(request) }, async base => {
      assert.equal((await (await fetch(base + '/api/companion/status')).json()).debugLog, undefined);
      assert.equal((await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).status, 200);
      assert.equal((await fetch(base + '/api/companion/debug', { method: 'POST', headers, body: '{}' })).status, 404);
    });
    await assert.rejects(access(disabled));

    const blocked = join(directory, 'not-a-directory'); await writeFile(blocked, 'synthetic file');
    await withServer({ provider: 'nvidia', key, debug: true }, { debugDirectory: blocked, provider: async () => answerFor(request) }, async base => {
      assert.equal((await (await fetch(base + '/api/companion/status')).json()).debugLog, 'unavailable');
      assert.equal((await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(request) })).status, 200);
    });
    console.log('PASS: opt-in local debug journal; correlated request/wire/raw-rejection/validation/UI events; key and reasoning redaction; origin/event guards; logging-off creates no file; write failure leaves answers available (synthetic data only).');
  } finally { await rm(directory, { recursive: true, force: true }); }
}
