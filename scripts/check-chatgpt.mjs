// Original synthetic Persian fixtures and local doubles only. No account login,
// .env loading, external network requests or real model/image inference.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { once } from 'node:events';
import { createChatGPT, CHATGPT_MODEL } from './chatgpt-provider.mjs';
import { credentialStorage } from './chatgpt-storage.mjs';
import { createCompanionServer } from './companion-server.mjs';
import { loadCompanion, loadCover, loadScene } from './load-companion.mjs';

const directory = await mkdtemp(join(tmpdir(), 'taleaura-chatgpt-'));
assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'synthetic-key', alg: 'RS256', use: 'sig' };
const scopes = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const memory = (initial = null) => { let value = initial; return { read: async () => structuredClone(value), write: async next => { value = structuredClone(next); }, value: () => structuredClone(value) }; };
function jwt(claims) {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: jwk.kid })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${header}.${payload}.${sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey).toString('base64url')}`;
}
function harness(initial = null) {
  const store = memory(initial), calls = [];
  let authorization, tokenNumber = 0, overrides = {}, modelAvailable = true, output = { kind: 'clarify', sentences: [] }, streamMode = 'ok', onToken;
  const fetcher = async (target, options = {}) => {
    const url = String(target); calls.push({ url, options });
    if (url.endsWith('/oauth/token')) {
      await onToken?.();
      const form = new URLSearchParams(options.body), now = Math.floor(Date.now() / 1000);
      assert.equal(form.get('resource'), 'https://api.openai.com/v1');
      assert.notEqual(form.get('client_id'), 'dynamic_agent_client');
      if (form.get('grant_type') === 'authorization_code') {
        assert.equal(form.get('redirect_uri'), authorization.searchParams.get('redirect_uri'));
        assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'), authorization.searchParams.get('code_challenge'));
      }
      tokenNumber++;
      return json({ token_type: 'Bearer', access_token: `synthetic-access-${tokenNumber}`, refresh_token: `synthetic-refresh-${tokenNumber}`, scope: scopes, expires_in: 3600,
        id_token: jwt({ iss: 'https://auth.openai.com', aud: form.get('client_id'), sub: 'synthetic-person', email: 'reader@example.test', exp: now + 3600, iat: now,
          ...(form.get('grant_type') === 'authorization_code' ? { nonce: authorization.searchParams.get('nonce') } : {}), ...overrides.claims }), ...overrides.token });
    }
    if (url.endsWith('/.well-known/jwks.json')) return json({ keys: [jwk] });
    if (url.endsWith('/.well-known/openid-configuration')) return json({ revocation_endpoint: 'https://auth.openai.com/api/accounts/oauth/revoke' });
    if (url.endsWith('/oauth/revoke')) return new Response(null, { status: 200 });
    if (url.endsWith('/v1/models')) return json({ models: modelAvailable ? [{ slug: CHATGPT_MODEL, visibility: 'list' }] : [{ slug: 'unrequested-model', visibility: 'list' }] });
    if (url.endsWith('/v1/responses')) {
      assert.match(options.headers.Authorization, /^Bearer synthetic-access-/);
      if (streamMode === 'network') throw new Error('synthetic-network');
      if (streamMode === 'quota') return json({ error: 'untrusted' }, 429);
      const content = streamMode === 'malformed' ? '{broken' : JSON.stringify(output);
      const terminal = { status: 'completed', output: [{ type: 'reasoning', summary: [{ text: 'PRIVATE_REASONING' }] }, { type: 'message', content: [{ type: 'output_text', text: content }] }], usage: { input_tokens: 123, output_tokens: 45, total_tokens: 168 } };
      const events = [{ type: 'response.created' }, { type: 'response.reasoning.delta', delta: 'PRIVATE_REASONING' }, { type: 'response.output_text.delta', delta: content }];
      if (streamMode === 'failed') events.push({ type: 'response.failed', response: { status: 'failed', error: { code: 'subscription_sharing_usage_limit_exceeded' }, usage: terminal.usage } });
      else if (streamMode === 'incomplete') events.push({ type: 'response.incomplete', response: { status: 'incomplete' } });
      else if (streamMode !== 'interrupted') events.push({ type: 'response.completed', response: terminal });
      const bytes = Buffer.from(events.map(e => `data: ${JSON.stringify(e)}\r\n\r\n`).join('') + 'data: [DONE]\r\n\r\n');
      // Split UTF-8 characters and CRLF/event boundaries deliberately.
      return new Response(new ReadableStream({ start(controller) { for (let i = 0; i < bytes.length; i += 17) controller.enqueue(bytes.subarray(i, i + 17)); controller.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
    }
    throw new Error('Unexpected external request in synthetic check');
  };
  return { store, calls, fetcher, setAuthorization: url => { authorization = new URL(url); }, overrides: value => { overrides = value; }, model: value => { modelAvailable = value; },
    output: value => { output = value; }, stream: value => { streamMode = value; }, onToken: work => { onToken = work; } };
}
const controller = () => new AbortController().signal;
const format = { type: 'json_schema', json_schema: { name: 'synthetic_answer', strict: true, schema: { type: 'object', additionalProperties: false, required: ['kind', 'sentences'], properties: { kind: { type: 'string' }, sentences: { type: 'array', items: { type: 'string' } } } } } };
async function login(client, h, id) {
  const { url } = await client.start('http://127.0.0.1:8787', id);
  const launch = client.launch(new URL(url).searchParams.get('ticket'));
  h.setAuthorization(launch.url);
  const auth = new URL(launch.url);
  const params = new URLSearchParams({ state: auth.searchParams.get('state'), code: 'synthetic-code', ...(id ? {} : { client_id: 'oaiapp_synthetic' }) });
  return { launch, auth, params, finish: () => client.callback(params, launch.cookie) };
}
try {
  const h = harness(), client = await createChatGPT({}, { storage: h.store, fetch: h.fetcher });
  assert.equal(h.calls.length, 0, 'startup/status never call a provider');
  const flow = await login(client, h);
  assert.equal(flow.auth.searchParams.get('agent_name_hint'), 'TaleAura');
  assert.equal(flow.auth.searchParams.get('client_id'), 'dynamic_agent_client');
  assert.match(flow.auth.searchParams.get('ext_agent_host_id'), /^urn:uuid:/);
  await assert.rejects(client.callback(new URLSearchParams({ ...Object.fromEntries(flow.params), state: 'wrong' }), flow.launch.cookie));
  await assert.rejects(client.callback(flow.params, 'wrong-cookie'));
  assert.equal(h.calls.length, 0, 'invalid state/cookie never exchange a code');
  await flow.finish();
  await assert.rejects(flow.finish(), 'callback is consumed once');
  assert.equal(client.status().mode, 'chatgpt'); assert.equal(client.status().configured, true);
  assert.ok(!JSON.stringify(client.status()).includes('synthetic-access'));
  const hostId = h.store.value().hostId, accountId = client.status().activeId;
  await client.welcome(); assert.equal(client.status().welcome, false);

  const repeated = await login(client, h, accountId);
  assert.equal(repeated.auth.searchParams.get('client_id'), 'oaiapp_synthetic');
  assert.equal(repeated.auth.searchParams.get('ext_agent_host_id'), hostId);
  assert.equal(repeated.auth.searchParams.has('agent_name_hint'), false);
  assert.ok(repeated.auth.searchParams.has('id_token_hint'));
  h.overrides({ claims: { sub: 'different-person' } });
  await assert.rejects(repeated.finish());
  assert.equal(h.store.value().accounts[0].accessToken, 'synthetic-access-1', 'invalid reauthorization preserves the active account');
  h.overrides({});

  for (const claims of [{ aud: 'wrong-client' }, { iss: 'https://wrong.test' }, { exp: 1 }, { nonce: 'wrong-nonce' }]) {
    const invalid = await login(client, h, accountId); h.overrides({ claims }); await assert.rejects(invalid.finish());
    assert.equal(h.store.value().accounts[0].accessToken, 'synthetic-access-1');
  }
  h.overrides({ token: { scope: 'openid email' } });
  const denied = await login(client, h, accountId); await assert.rejects(denied.finish(), e => e.key === 'gptPermissionRequired'); h.overrides({});
  const cancel = await login(client, h, accountId); client.cancel(); await assert.rejects(cancel.finish());
  const late = await login(client, h, accountId);
  let releaseToken, startedToken;
  const enteredToken = new Promise(resolve => { startedToken = resolve; });
  h.onToken(() => { startedToken(); return new Promise(resolve => { releaseToken = resolve; }); });
  const lateResult = late.finish(); await enteredToken; client.cancel(); releaseToken();
  await assert.rejects(lateResult); h.onToken(null);
  assert.equal(h.store.value().accounts[0].accessToken, 'synthetic-access-1', 'cancelled in-flight login cannot overwrite credentials');

  const badSignature = await login(client, h, accountId);
  h.overrides({ token: { id_token: jwt({ sub: 'synthetic-person', nonce: badSignature.auth.searchParams.get('nonce') }) + 'x' } });
  await assert.rejects(badSignature.finish()); h.overrides({});

  const messages = [{ role: 'system', content: 'Synthetic policy' }, { role: 'user', content: 'لیلا کجا نشسته بود؟' }];
  const usage = [], observed = [];
  assert.deepEqual(await client.complete(messages, format, 'answer', controller(), { usage: data => usage.push(data), content: text => observed.push(text) }), { kind: 'clarify', sentences: [] });
  const sent = JSON.parse(h.calls.at(-1).options.body);
  assert.equal(sent.model, 'gpt-6-luna'); assert.equal(sent.reasoning.effort, 'medium'); assert.equal(sent.input[0].role, 'developer');
  assert.equal(sent.stream, true); assert.equal(sent.store, false); assert.deepEqual(sent.text.format.schema, format.json_schema.schema);
  assert.ok(!['temperature', 'max_output_tokens', 'previous_response_id', 'tools'].some(k => k in sent));
  assert.ok(!observed.join('').includes('PRIVATE_REASONING')); assert.equal(usage[0].usage.total_tokens, 168);
  for (const mode of ['failed', 'incomplete', 'interrupted', 'malformed', 'quota', 'network']) {
    h.stream(mode); const before = h.calls.filter(c => c.url.endsWith('/responses')).length;
    await assert.rejects(client.complete(messages, format, 'answer', controller()), e => mode === 'failed' || mode === 'quota' ? e.key === 'chatRateLimit' : true);
    assert.equal(h.calls.filter(c => c.url.endsWith('/responses')).length, before + 1, 'no inference retry/fallback');
  }
  h.stream('ok'); const stopped = new AbortController(); stopped.abort();
  const beforeStop = h.calls.length; await assert.rejects(client.complete(messages, format, 'answer', stopped.signal)); assert.equal(h.calls.length, beforeStop);

  const expired = h.store.value(); expired.accounts[0].expiresAt = Date.now() - 1;
  const refreshing = harness(expired), resumed = await createChatGPT({}, { storage: refreshing.store, fetch: refreshing.fetcher });
  await Promise.all([resumed.complete(messages, format, 'answer', controller()), resumed.complete(messages, format, 'answer', controller())]);
  assert.equal(refreshing.calls.filter(c => c.url.endsWith('/oauth/token')).length, 1, 'serialized rotating refresh');
  assert.equal(refreshing.store.value().hostId, hostId);
  assert.equal(new URLSearchParams(refreshing.calls[0].options.body).get('client_id'), 'oaiapp_synthetic');
  await resumed.logout(); assert.equal(resumed.status().mode, 'chatgpt'); assert.equal(resumed.status().connected, false);
  assert.equal(refreshing.store.value().accounts[0].clientId, 'oaiapp_synthetic'); assert.equal(refreshing.store.value().accounts[0].idToken, null);
  await assert.rejects(resumed.complete(messages, format, 'answer', controller()), e => e.key === 'gptSignInRequired');
  resumed.close();
  const brokenStorage = await createChatGPT({}, { storage: { read: async () => { throw new Error('synthetic-corruption'); }, write: async () => assert.fail('must not overwrite unreadable credentials') } });
  assert.equal(brokenStorage.status().mode, 'chatgpt'); assert.equal(brokenStorage.status().error, 'gptStorageError');
  await assert.rejects(brokenStorage.start('http://127.0.0.1:8787')); brokenStorage.close();

  h.model(false); await client.refreshModels(); assert.equal(client.status().configured, false);
  await assert.rejects(client.complete(messages, format, 'answer', controller()), e => e.key === 'chatModelUnavailable');
  h.model(true); await client.refreshModels();

  // Real filesystem protection with SYNTHETIC credentials, including Windows DPAPI.
  const protectedStore = credentialStorage(directory);
  await protectedStore.write(h.store.value()); assert.deepEqual(await protectedStore.read(), h.store.value());
  if (process.platform === 'win32') assert.ok(!(await readFile(join(directory, 'chatgpt-auth.json'), 'utf8')).includes('synthetic-access'));

  // Exercise the real relay, shared validation and both existing image stages.
  const companion = await loadCompanion(), cover = await loadCover(), scene = await loadScene();
  const text = 'لیلا کنار پنجرهٔ ایستگاه قدیمی نشسته بود. پاکت آبی هنوز بسته بود.';
  const future = 'راز_آینده فقط بعد از محدودهٔ مجاز است.';
  const snapshot = { book: { id: 'synthetic-gpt-book', instanceId: 'instance-1', pageCount: 2, reading: { V: { pdf_page_index: 0, zoom_or_fit: 'width' }, K: { pdf_page_index: 1, offset: 0 }, F: { pdf_page_index: 2, offset: 0 }, boundary_revision: 1 } }, generationId: 'generation-1',
    pages: [text, future].map((rawText, pdfPageIndex) => ({ documentId: 'synthetic-gpt-book', generationId: 'generation-1', pdfPageIndex, rawText, warnings: [], blocks: [{ id: `block-${pdfPageIndex}`, rawStart: 0, rawEnd: Array.from(rawText).length, normalizedText: rawText }] })),
    conversation: { documentId: 'synthetic-gpt-book', instanceId: 'instance-1', epoch: 'epoch-1', turns: [] } };
  const request = companion.buildRequest(snapshot, 'لیلا کجا بود؟', 'question', undefined, 0);
  const relayHarness = harness(h.store.value());
  relayHarness.output({ kind: 'answer', sentences: [{ text: 'لیلا کنار پنجرهٔ ایستگاه نشسته بود.', sourceIds: [request.passages[0].id], quote: text, interpretation: false }] });
  let images = 0;
  const imageBytes = Buffer.alloc(32); Buffer.from([137,80,78,71,13,10,26,10]).copy(imageBytes);
  const server = await createCompanionServer({ provider: 'nvidia', key: 'synthetic-nvidia', imageProvider: 'cloudflare', cloudflareAccountId: 'a'.repeat(32), cloudflareKey: 'synthetic-cloudflare', debug: true }, {
    usageDirectory: directory, debugDirectory: directory, coverDebugDirectory: directory,
    chatgpt: { storage: relayHarness.store, fetch: relayHarness.fetcher },
    fetch: async (target, options) => {
      assert.ok(String(target).startsWith('https://api.cloudflare.com/'), 'ChatGPT never silently calls NVIDIA'); images++;
      assert.ok(options.body instanceof FormData); assert.equal(options.body.get('width'), '1024'); assert.equal(options.body.get('height'), '1024');
      assert.equal(options.headers.Authorization, 'Bearer synthetic-cloudflare');
      return json({ success: true, result: { image: imageBytes.toString('base64') } });
    },
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, data, origin = 'http://127.0.0.1:5173') => fetch(base + path, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  try {
    assert.equal((await (await fetch(base + '/api/companion/status')).json()).provider, 'chatgpt');
    const status = await (await fetch(base + '/api/companion/chatgpt/status')).json();
    assert.ok(!JSON.stringify(status).includes('synthetic-access')); assert.equal(status.imageProvider, 'cloudflare');
    assert.equal((await post('/api/companion/chatgpt/logout', {}, 'https://foreign.test')).status, 403);
    const answer = await post('/api/companion/ask', request);
    assert.equal(answer.status, 200, JSON.stringify(await answer.clone().json()));
    assert.equal((await answer.json()).answer.sentences[0].text, 'لیلا کنار پنجرهٔ ایستگاه نشسته بود.');
    assert.ok(!relayHarness.calls.at(-1).options.body.includes('راز_آینده'));
    const coverRequest = cover.buildCoverRequest({ documentId: snapshot.book.id, instanceId: 'instance-1', generationId: 'generation-1', jobId: randomUUID() }, snapshot.pages, 2);
    relayHarness.output({ concept: 'A single blue envelope below a station window', settingPeriod: 'Unspecified era', setting: 'Old station', characters: 'Leila', atmosphere: 'Quiet', visualMotifs: 'A blue envelope', palette: 'Blue and ivory', detailedSynopsis: 'لیلا کنار پنجرهٔ ایستگاه نشسته است.' });
    const coverResponse = await post('/api/companion/cover', coverRequest); assert.equal(coverResponse.status, 200, JSON.stringify(await coverResponse.clone().json()));
    assert.equal(JSON.parse(relayHarness.calls.at(-1).options.body).reasoning.effort, 'low'); assert.equal(images, 1);
    const sceneRequest = scene.buildSceneRequest(snapshot, scene.emptyScenes(snapshot), 0, randomUUID());
    relayHarness.output({ decision: 'generate', reuseId: '', label: 'کنار پنجره', description: 'A blue envelope beside an old railway window.', sceneQuote: text, entityIds: [], sourceIds: ['S1'], entities: [] });
    const sceneResponse = await post('/api/companion/scene', sceneRequest); assert.equal(sceneResponse.status, 200, JSON.stringify(await sceneResponse.clone().json()));
    assert.equal(JSON.parse(relayHarness.calls.at(-1).options.body).reasoning.effort, 'medium'); assert.equal(images, 2);
    assert.ok(!relayHarness.calls.at(-1).options.body.includes('راز_آینده'));
    relayHarness.stream('incomplete');
    const failedCover = await post('/api/companion/cover', coverRequest); assert.equal(failedCover.status, 400); assert.equal(images, 2, 'truncation stops before image dispatch');
    relayHarness.stream('ok');
    await post('/api/companion/chatgpt/logout', {});
    assert.equal((await (await fetch(base + '/api/companion/status')).json()).provider, 'chatgpt', 'sign-out never falls back');
    assert.equal((await post('/api/companion/ask', request)).status, 503);
    const loginReply = await (await post('/api/companion/chatgpt/login', { accountId })).json();
    assert.ok(!loginReply.url.includes('id_token_hint'), 'browser receives only a local launch URL');
    const launchReply = await fetch(loginReply.url, { redirect: 'manual' });
    assert.equal(launchReply.status, 302); assert.match(launchReply.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
    relayHarness.setAuthorization(launchReply.headers.get('location'));
    const auth = new URL(launchReply.headers.get('location'));
    assert.equal(auth.searchParams.get('redirect_uri'), base + '/auth/callback');
    const callbackReply = await fetch(base + '/auth/callback?' + new URLSearchParams({ state: auth.searchParams.get('state'), code: 'synthetic-code' }), {
      headers: { Cookie: launchReply.headers.get('set-cookie').split(';')[0] },
    });
    assert.equal(callbackReply.status, 200);
    const callbackHtml = await callbackReply.text(); assert.ok(callbackHtml.includes('ورود انجام شد') && callbackHtml.includes('Signed in'));
    assert.equal((await (await fetch(base + '/api/companion/status')).json()).configured, true);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  const ledger = JSON.parse(await readFile(join(directory, 'companion-usage.json'), 'utf8'));
  const lunaCalls = ledger.calls.filter(c => c.provider === 'chatgpt');
  assert.equal(lunaCalls.length, 4); assert.ok(lunaCalls.every(c => c.model === CHATGPT_MODEL && c.cost.usd === null));
  assert.ok(lunaCalls.some(c => c.usage.inputTokens === 123 && c.usage.outputTokens === 45));
  assert.ok(ledger.calls.filter(c => c.purpose.endsWith('_image')).every(c => c.provider === 'cloudflare'));
  for (const file of (await readdir(directory)).filter(f => /debug|usage/.test(f))) {
    const saved = await readFile(join(directory, file), 'utf8');
    assert.ok(!saved.includes('synthetic-access') && !saved.includes('synthetic-refresh') && !saved.includes('PRIVATE_REASONING'));
    if (file === 'cover-debug.jsonl') assert.ok(!saved.includes('A blue envelope beside an old railway window.'), 'scene content never enters cover logs');
  }
  client.close();
  console.log('PASS: synthetic ChatGPT OAuth/PKCE/state/cookie/ID-token validation, registration persistence, refresh, protected credential storage, bounded SSE completion/failure/no retry, Luna routing for companion/cover/scene, unchanged boundaries/image provider, private usage and no sign-out fallback. Live login/model quality and browser behavior NOT TESTED.');
} finally { await rm(directory, { recursive: true, force: true }); }
