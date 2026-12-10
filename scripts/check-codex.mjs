// Synthetic CLI process/protocol doubles and original Persian fixtures only.
// No Codex sign-in, model call, personal book or real generated image.
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createCodex, CODEX_TEXT_MODEL, CODEX_IMAGE_MODEL } from './codex-provider.mjs';
import { createCompanionServer } from './companion-server.mjs';
import { loadCompanion, loadCover, loadScene } from './load-companion.mjs';
import { transformWithEsbuild } from 'vite';

const directory = await mkdtemp(join(tmpdir(), 'taleaura-codex-check-'));
assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
const png = Buffer.alloc(32); Buffer.from([137,80,78,71,13,10,26,10]).copy(png); png.write('IHDR', 12); png.writeUInt32BE(1024, 16); png.writeUInt32BE(1024, 20);
function cliDouble() {
  let connected = false, imageAvailable = true, output = { kind: 'clarify', sentences: [] }, mode = 'ok', childNumber = 0, lastChild, usageTimeout = false;
  const calls = [], starts = [], threads = new Map();
  let catalog = 'ok', holdModels = false, imageBytes = png; const deferredModels = [];
  function spawn(executable, args, options) {
    starts.push({ executable, args, options });
    assert.equal(options.shell, false); assert.equal(options.windowsHide, true);
    assert.ok(!('OPENAI_API_KEY' in options.env) && !('TALEAURA_NVIDIA_API_KEY' in options.env));
    assert.ok(args.some(x => x === 'model_providers.taleaura_codex.request_max_retries=0'));
    const child = new EventEmitter(); lastChild = child; const childId = ++childNumber;
    child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.killed = false;
    child.kill = () => { child.killed = true; child.emit('exit', 0); return true; };
    const send = msg => { const bytes = Buffer.from(JSON.stringify(msg) + '\n'); for (let i=0;i<bytes.length;i+=7) child.stdout.write(bytes.subarray(i,i+7)); };
    child.stdin = new Writable({ write(chunk, _encoding, done) {
      const request = JSON.parse(chunk.toString()); calls.push(request);
      queueMicrotask(() => {
        if (child.killed || request.id === undefined || request.error) return;
        const reply = result => send({ id: request.id, result });
        const { method, params } = request;
        if (method === 'initialize') return reply({ userAgent: 'synthetic-codex' });
        if (method === 'account/read') return reply({ account: connected ? { type: 'chatgpt', email: 'reader@example.test', planType: 'plus' } : null, requiresOpenaiAuth: true });
        if (method === 'account/rateLimits/read') { if (usageTimeout) return; return reply({ rateLimits: { primary: { usedPercent: 25, windowDurationMins: 300, resetsAt: 1900000000 }, secondary: { usedPercent: 72, windowDurationMins: 10080, resetsAt: 1900600000 }, credits: { balance: 'PRIVATE_BALANCE' } } }); }
        if (method === 'account/usage/read') return reply({ summary: { lifetimeTokens: 123456, privateNote: 'PRIVATE_ACCOUNT_DATA' }, dailyUsageBuckets: [{ startDate: '2026-12-10', tokens: 42 }] });
        if (method === 'model/list') {
          const result = () => reply(catalog === 'broken' ? { data: null } : catalog === 'paginated' && !params.cursor ? { data: [], nextCursor: 'page-2' } : catalog === 'loop' ? { data: [], nextCursor: 'same-cursor' } : {
            data: [{ id: 'luna', model: catalog === 'missing' ? 'gpt-6-luna' : CODEX_TEXT_MODEL, hidden: false,
              supportedReasoningEfforts: [{ reasoningEffort: 'low' }, ...(catalog === 'effort' ? [] : [{ reasoningEffort: 'medium' }])] },
              { id: 'synthetic-sol', model: 'synthetic-sol', displayName: 'Synthetic Sol', supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'medium' }] },
              { id: 'synthetic-incompatible', model: 'synthetic-incompatible', supportedReasoningEfforts: [{ reasoningEffort: 'high' }] }] });
          if (holdModels) deferredModels.push(result); else result();
          return;
        }
        if (method === 'modelProvider/capabilities/read') return reply({ imageGeneration: imageAvailable, namespaceTools: true, webSearch: false });
        if (method === 'account/login/start') { reply({ type: 'chatgpt', loginId: 'login-1', authUrl: 'https://auth.openai.com/synthetic-login' }); return; }
        if (method === 'account/login/cancel') return reply({ status: 'canceled' });
        if (method === 'account/logout') { connected = false; return reply({}); }
        if (method === 'thread/start') {
          assert.equal(params.ephemeral, true); assert.equal(params.sandbox, 'read-only'); assert.equal(params.approvalPolicy, 'never');
          assert.ok(!params.cwd.startsWith(resolve('.'))); assert.ok([CODEX_TEXT_MODEL, 'synthetic-sol'].includes(params.model));
          const id = `thread-${childId}-${threads.size}`; threads.set(id, params);
          return reply({ thread: { id }, model: params.model, modelProvider: 'taleaura_codex' });
        }
        if (method === 'thread/unsubscribe') return reply({});
        if (method === 'turn/start') {
          assert.equal(params.model, threads.get(params.threadId).model); assert.equal(params.summary, 'none');
          const thread = threads.get(params.threadId), image = thread.config['features.image_generation'];
          const turnId = `turn-${calls.length}`;
          reply({ turn: { id: turnId, status: 'inProgress', items: [] } });
          send({ method: 'item/reasoning/textDelta', params: { threadId: params.threadId, turnId, delta: 'PRIVATE_REASONING' } });
          if (mode === 'hang') return;
          if (mode === 'quota') return send({ method: 'turn/completed', params: { threadId: params.threadId, turn: { id: turnId, status: 'failed', error: { codexErrorInfo: 'usageLimitExceeded' } } } });
          const item = image ? { type: 'imageGeneration', id: 'image-1', status: 'completed', result: imageBytes.toString('base64'), savedPath: 'C:/PRIVATE_MODEL_PATH/never-read.png' }
            : { type: 'agentMessage', id: 'answer-1', phase: 'final_answer', text: mode === 'malformed' ? '{broken' : JSON.stringify(output) };
          send({ method: 'item/started', params: { threadId: params.threadId, turnId, item } });
          send({ method: 'item/completed', params: { threadId: params.threadId, turnId, item } });
          if (mode === 'unexpected') send({ method: 'item/completed', params: { threadId: params.threadId, turnId, item: { id: 'exec', type: 'commandExecution' } } });
          send({ method: 'thread/tokenUsage/updated', params: { threadId: params.threadId, turnId, tokenUsage: { last: { inputTokens: 111, outputTokens: 22, totalTokens: 133 }, total: { inputTokens: 222, outputTokens: 44, totalTokens: 266 } } } });
          send({ method: 'turn/completed', params: { threadId: params.threadId, turn: { id: turnId, status: mode === 'incomplete' ? 'interrupted' : 'completed', items: [] } } });
          return;
        }
        assert.fail('Unexpected CLI RPC: ' + method);
      }); done();
    } });
    child.finishLogin = () => { connected = true; send({ method: 'account/login/completed', params: { loginId: 'login-1', success: true } }); };
    child.invalidateUsage = () => send({ method: 'account/rateLimits/updated', params: {} });
    return child;
  }
  return { spawn, starts, calls, connect: () => { connected = true; }, finishLogin: () => lastChild.finishLogin(), image: flag => { imageAvailable = flag; }, output: value => { output = value; }, mode: value => { mode = value; }, usageTimeout: flag => { usageTimeout = flag; }, last: () => lastChild,
    imageBytes: value => { imageBytes = value; }, catalog: value => { catalog = value; }, holdModels: () => { holdModels = true; }, releaseModels: () => { holdModels = false; for (const reply of deferredModels.splice(0)) reply(); } };
}
const schema = { type: 'json_schema', json_schema: { name: 'synthetic', strict: true, schema: { type: 'object' } } };
const messages = [{ role: 'system', content: 'Synthetic policy' }, { role: 'user', content: 'لیلا کنار پنجره بود؟' }];
try {
  assert.equal(CODEX_TEXT_MODEL, 'gpt-5.6-luna', 'explicitly approved CLI pin; direct Responses pin remains separate');
  const source = await readFile(new URL('../apps/web/src/codex-connect.ts', import.meta.url), 'utf8');
  const compiled = await transformWithEsbuild(source, 'codex-connect.ts', { loader: 'ts', target: 'es2022' });
  const { connectCodex } = await import('data:text/javascript;base64,' + Buffer.from(compiled.code).toString('base64'));
  const clientCalls = [];
  let savedLogin = false, clientError = null, authUrl = 'https://auth.openai.com/synthetic-login';
  const fetchDouble = async (path, options) => {
    clientCalls.push({ path, options });
    const data = clientError ? { error: clientError } : path.endsWith('/status') ? { connected: savedLogin } : path.endsWith('/login') ? { url: authUrl } : {};
    return new Response(JSON.stringify(data), { status: clientError ? 503 : 200 });
  };
  assert.equal((await connectCodex(false, fetchDouble)).url, authUrl);
  assert.deepEqual(clientCalls.map(c => c.path), ['/api/companion/chatgpt/select', '/api/companion/codex/status', '/api/companion/codex/login']);
  assert.equal(clientCalls[0].options.body, '{"mode":"codex"}');
  savedLogin = true; clientCalls.length = 0;
  assert.deepEqual(await connectCodex(true, fetchDouble), { alreadyConnected: true });
  assert.equal(clientCalls.length, 1, 'saved connection does not open another login');
  savedLogin = false; clientError = 'codexMissing'; clientCalls.length = 0;
  await assert.rejects(connectCodex(true, fetchDouble), /codexMissing/); assert.equal(clientCalls.length, 1, 'no auth retry on connection error');
  clientError = null;
  for (const invalid of ['https://foreign.test/auth', 'https://user:password@auth.openai.com/auth']) {
    authUrl = invalid; await assert.rejects(connectCodex(true, fetchDouble), /codexLoginFailed/);
  }
  const missing = await createCodex({}, { directory: join(directory, 'missing-cli'), spawn: () => { throw new Error('synthetic-missing-executable'); } });
  assert.equal((await missing.check()).error, 'codexMissing'); missing.close();
  const fake = cliDouble(), codex = await createCodex({}, { directory: join(directory, 'cli'), spawn: fake.spawn, usageTimeoutMs: 20 });
  assert.equal(fake.starts.length, 0, 'construction does not spawn a CLI or infer');
  assert.equal((await codex.check()).connected, false);
  await assert.rejects(codex.complete(messages, schema, 'answer', new AbortController().signal), e => e.key === 'gptSignInRequired');
  const [firstLogin, concurrentLogin] = await Promise.all([codex.login(), codex.login()]);
  assert.equal(firstLogin.url, 'https://auth.openai.com/synthetic-login'); assert.deepEqual(firstLogin, concurrentLogin);
  assert.deepEqual(await codex.login(), firstLogin, 'reopen a pending login rather than replace it');
  fake.holdModels(); fake.finishLogin();
  assert.equal(codex.status().pending, false); assert.equal(codex.status().checking, true, 'polling continues after OAuth until metadata completes');
  // Let account/read advance into the delayed catalog before releasing it.
  await new Promise(resolve => setImmediate(resolve)); fake.releaseModels();
  await codex.refreshModels(); assert.equal(codex.status().configured, true); assert.equal(codex.status().imageAvailable, true);
  assert.equal(codex.status().checking, false);
  assert.deepEqual(await codex.login(), { alreadyConnected: true });
  fake.catalog('paginated'); await codex.refreshModels(); assert.equal(codex.status().configured, true);
  assert.ok(fake.calls.some(c => c.method === 'model/list' && c.params.cursor === 'page-2'), 'read later catalog pages');
  for (const [catalog, error] of [['broken', 'codexCatalogUnavailable'], ['missing', 'codexModelUnavailable'], ['effort', 'codexReasoningUnavailable'], ['loop', 'codexCatalogUnavailable']]) {
    fake.catalog(catalog); await codex.refreshModels().catch(() => {});
    assert.equal(codex.status().connected, true, 'catalog failure does not invalidate login');
    assert.equal(codex.status().configured, false); assert.equal(codex.status().error, error);
    assert.deepEqual(await codex.login(), { alreadyConnected: true });
    const before = fake.calls.filter(c => c.method === 'turn/start').length;
    await assert.rejects(codex.complete(messages, schema, 'answer', new AbortController().signal), e => e.key === error);
    assert.equal(fake.calls.filter(c => c.method === 'turn/start').length, before, 'no model substitution or inference with unavailable catalog');
  }
  fake.catalog('ok'); await codex.refreshModels();
  const usage = [], observed = [];
  assert.deepEqual(await codex.complete(messages, schema, 'answer', new AbortController().signal, { usage: data => usage.push(data), content: text => observed.push(text) }), { kind: 'clarify', sentences: [] });
  assert.equal(fake.calls.filter(c=>c.method==='turn/start').at(-1).params.effort, 'medium');
  assert.equal(usage[0].usage.input_tokens, 222, 'fresh thread totals include all turn steps'); assert.ok(!observed.join('').includes('PRIVATE_REASONING'));
  const [accountReport, sameReport] = await Promise.all([codex.usage(), codex.usage()]);
  assert.equal(accountReport.windows[0].primary.usedPercent, 25); assert.equal(accountReport.lifetimeTokens, 123456);
  assert.deepEqual(accountReport, sameReport); await codex.usage();
  assert.equal(fake.calls.filter(c=>c.method==='account/rateLimits/read').length,1,'quota reads are cached/coalesced, not inference');
  assert.ok(!JSON.stringify(accountReport).includes('PRIVATE_'));
  assert.equal(await codex.image('A single blue envelope. No text.', new AbortController().signal), png.toString('base64'));
  codex.selectModel('synthetic-sol');
  await codex.complete(messages,schema,'cover_brief',new AbortController().signal);
  assert.equal(fake.calls.filter(c=>c.method==='turn/start').at(-1).params.model,'synthetic-sol');
  assert.equal(fake.calls.filter(c=>c.method==='turn/start').at(-1).params.effort,'low');
  await codex.image('One envelope.',new AbortController().signal);
  assert.equal(fake.calls.filter(c=>c.method==='turn/start').at(-1).params.model,'synthetic-sol');
  codex.selectModel(CODEX_TEXT_MODEL);
  assert.equal(fake.calls.filter(c=>c.method==='account/login/start').length, 1, 'same CLI login for text and images');
  fake.image(false); await codex.refreshModels();
  await assert.rejects(codex.image('x', new AbortController().signal), e=>e.key==='codexImageUnavailable');
  fake.image(true); await codex.refreshModels();
  for (const mode of ['quota','malformed','incomplete','unexpected']) {
    fake.mode(mode); const before = fake.calls.filter(c=>c.method==='turn/start').length;
    await assert.rejects(codex.complete(messages, schema, 'answer', new AbortController().signal));
    assert.equal(fake.calls.filter(c=>c.method==='turn/start').length, before+1);
  }
  fake.mode('hang'); const abort = new AbortController();
  const beforeHang = fake.calls.filter(c=>c.method==='turn/start').length;
  const hanging = codex.complete(messages, schema, 'answer', abort.signal);
  while (fake.calls.filter(c=>c.method==='turn/start').length <= beforeHang) await new Promise(resolve=>setImmediate(resolve));
  fake.last().invalidateUsage(); fake.usageTimeout(true);
  const keepAlive = setInterval(()=>{},1000);
  let partialUsage;
  try { partialUsage = await codex.usage(); } finally { clearInterval(keepAlive); }
  assert.equal(partialUsage.lifetimeTokens,123456); assert.deepEqual(partialUsage.windows,[]);
  assert.equal(fake.last().killed,false,'quota timeout must not interrupt active generation');
  setImmediate(()=>abort.abort()); await assert.rejects(hanging); assert.equal(fake.last().killed, true);
  codex.close();

  const expiring = cliDouble(), expired = await createCodex({}, { directory: join(directory, 'expired-login'), spawn: expiring.spawn, loginTimeoutMs: 10 });
  try {
    await expired.login();
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(expired.status().pending, false); assert.equal(expired.status().error, 'gptSignInExpired');
    assert.equal(expiring.calls.filter(c=>c.method==='account/login/cancel').length,1);
    await expired.login(); await expired.cancel();
    assert.equal(expired.status().pending,false); assert.equal(expired.status().error,null);
  } finally { expired.close(); }

  const companion = await loadCompanion(), cover = await loadCover(), scene = await loadScene();
  // Match the observed native resolution without storing a private image.
  assert.equal(cover.validIllustrationSize(1254, 1254, CODEX_IMAGE_MODEL), true);
  assert.equal(cover.validIllustrationSize(1254, 1254), false, 'external providers retain 1024-square validation');
  for (const [width, height] of [[1254, 1024], [0, 0], [511, 511], [4097, 4097], [NaN, NaN], [1254.5, 1254.5]])
    assert.equal(cover.validIllustrationSize(width, height, CODEX_IMAGE_MODEL), false);
  const text = 'لیلا کنار پنجرهٔ ایستگاه قدیمی نشسته بود. پاکت آبی بسته بود.';
  const snapshot = { book: { id: 'synthetic-codex-book', instanceId: 'instance-1', pageCount: 2, reading: { V: { pdf_page_index: 0, zoom_or_fit: 'width' }, K: { pdf_page_index: 1, offset: 0 }, F: { pdf_page_index: 2, offset: 0 }, boundary_revision: 1 } }, generationId: 'generation-1',
    pages: [text,'راز_آینده فقط بعد از محدودهٔ مجاز است.'].map((rawText,pdfPageIndex)=>({ documentId: 'synthetic-codex-book', generationId: 'generation-1', pdfPageIndex, rawText, warnings: [], blocks: [{ id: `block-${pdfPageIndex}`, rawStart: 0, rawEnd: Array.from(rawText).length, normalizedText: rawText }] })),
    conversation: { documentId: 'synthetic-codex-book', instanceId: 'instance-1', epoch: 'epoch-1', turns: [] } };
  let state = { version: 1, hostId: `urn:uuid:${randomUUID()}`, mode: 'codex', activeId: null, accounts: [], welcomed: true };
  const pipeline = cliDouble(); pipeline.connect();
  const server = await createCompanionServer({ provider: 'nvidia', imageProvider: 'cloudflare' }, {
    usageDirectory: directory, debugDirectory: directory, coverDebugDirectory: directory, settingsPath: join(directory,'.env'),
    chatgpt: { storage: { read: async()=>state, write: async value=>{state=value;} } },
    codex: { directory: join(directory,'pipeline-cli'), spawn: pipeline.spawn },
    fetch: async()=>assert.fail('Codex mode must not dispatch NVIDIA, Cloudflare or direct OAuth requests'),
  });
  server.listen(0,'127.0.0.1'); await once(server,'listening'); const base=`http://127.0.0.1:${server.address().port}`;
  const post=(path,data,origin='http://127.0.0.1:5173')=>fetch(base+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
  try {
    const status=await(await fetch(base+'/api/companion/status')).json(); assert.equal(status.provider,'codex'); assert.equal(status.model,CODEX_TEXT_MODEL); assert.equal(status.coversConfigured,true,'no separate image credentials required');
    assert.deepEqual(await(await post('/api/companion/codex/login',{})).json(),{alreadyConnected:true});
    assert.equal(pipeline.calls.filter(c=>c.method==='account/login/start').length,0,'persisted login reused after adapter startup');
    const catalog = await (await fetch(base+'/api/companion/codex/status')).json();
    assert.ok(catalog.models.some(m=>m.id==='synthetic-sol' && m.compatible));
    assert.equal((await post('/api/companion/settings',{codexModel:'synthetic-incompatible'})).status,400);
    assert.equal((await post('/api/companion/settings',{codexModel:'not-listed'})).status,400);
    assert.equal((await post('/api/companion/settings',{codexModel:'synthetic-sol'})).status,200);
    assert.equal((await (await fetch(base+'/api/companion/status')).json()).model,'synthetic-sol');
    assert.ok((await readFile(join(directory,'.env'),'utf8')).includes('TALEAURA_CODEX_MODEL=synthetic-sol'));
    assert.equal(pipeline.calls.filter(c=>c.method==='turn/start').length,0,'model selection is metadata/configuration only');
    pipeline.output({kind:'clarify',sentences:[]});
    const selected = companion.buildRequest(snapshot,'لیلا کجاست؟','question',undefined,0);
    assert.equal((await post('/api/companion/ask',selected)).status,200);
    assert.equal(pipeline.calls.filter(c=>c.method==='turn/start').at(-1).params.model,'synthetic-sol');
    assert.equal(pipeline.calls.filter(c=>c.method==='turn/start').at(-1).params.effort,'medium');
    await post('/api/companion/settings',{codexModel:CODEX_TEXT_MODEL});
    const selectionCalls = pipeline.calls.filter(c=>c.method==='turn/start').length;
    const localOnly=await(await fetch(base+'/api/companion/usage')).json(); assert.equal(localOnly.codex,null);
    assert.equal(pipeline.calls.filter(c=>c.method==='account/rateLimits/read').length,0,'collapsed panel reads local counters only');
    const account=await(await fetch(base+'/api/companion/usage?account=1')).json(); assert.equal(account.codex.windows[0].primary.usedPercent,25);
    assert.ok(!JSON.stringify(account).includes('PRIVATE_'));
    assert.equal((await post('/api/companion/codex/logout',{},'https://foreign.test')).status,403);
    const request=companion.buildRequest(snapshot,'لیلا کجا بود؟','question',undefined,0);
    for (const [catalog,error] of [['missing','codexModelUnavailable'],['effort','codexReasoningUnavailable'],['broken','codexCatalogUnavailable']]) {
      pipeline.catalog(catalog); await post('/api/companion/codex/models',{});
      const failed=await post('/api/companion/ask',request);
      assert.equal(failed.status,503); assert.equal((await failed.json()).error,error,'preserve specific setup errors through HTTP');
      assert.equal(pipeline.calls.filter(c=>c.method==='turn/start').length,selectionCalls);
    }
    pipeline.catalog('ok'); await post('/api/companion/codex/models',{});
    pipeline.output({ kind:'answer',sentences:[{text:'لیلا کنار پنجرهٔ ایستگاه نشسته بود.',sourceIds:[request.passages[0].id],quote:text,interpretation:false}] });
    const answer=await post('/api/companion/ask',request); assert.equal(answer.status,200,JSON.stringify(await answer.clone().json()));
    assert.ok(!JSON.stringify(pipeline.calls.filter(c=>c.method==='turn/start').at(-1)).includes('راز_آینده'));
    pipeline.output({concept:'One blue envelope by a station window',settingPeriod:'Unspecified',setting:'Station',characters:'Leila',atmosphere:'Quiet',visualMotifs:'Blue envelope',palette:'Blue and ivory',detailedSynopsis:'لیلا کنار پنجرهٔ ایستگاه نشسته است.'});
    const nativePng = Buffer.from(png); nativePng.writeUInt32BE(1254, 16); nativePng.writeUInt32BE(1254, 20); pipeline.imageBytes(nativePng);
    const coverRequest=cover.buildCoverRequest({documentId:snapshot.book.id,instanceId:'instance-1',generationId:'generation-1',jobId:randomUUID()},snapshot.pages,2);
    const reply=await post('/api/companion/cover',coverRequest); assert.equal(reply.status,200,JSON.stringify(await reply.clone().json()));
    const coverResult = await reply.json(); assert.equal(coverResult.model,CODEX_IMAGE_MODEL); assert.equal(coverResult.image.base64,nativePng.toString('base64'),'native bytes preserved');
    const report = await post('/api/companion/cover-debug', { traceId: coverRequest.identity.jobId, event: 'client.image_decoded', data: { mime: 'image/png', width: 1254, height: 1254 } });
    assert.equal(report.status,200,'actual native dimensions accepted in whitelisted client metadata');
    assert.equal((await post('/api/companion/cover-debug', { traceId: coverRequest.identity.jobId, event: 'client.image_decoded', data: { mime: 'image/png', width: 100000, height: 100000 } })).status,400);
    const sceneRequest=scene.buildSceneRequest(snapshot,scene.emptyScenes(snapshot),0,randomUUID());
    pipeline.output({decision:'generate',reuseId:'',label:'کنار پنجره',description:'A blue envelope beside an old railway window.',sceneQuote:text,entityIds:[],sourceIds:['S1'],entities:[]});
    const sceneReply=await post('/api/companion/scene',sceneRequest); assert.equal(sceneReply.status,200,JSON.stringify(await sceneReply.clone().json()));
    assert.equal((await sceneReply.json()).image.base64,nativePng.toString('base64'));
    assert.ok(!JSON.stringify(pipeline.calls.filter(c=>c.method==='turn/start').slice(-2)).includes('راز_آینده'));
    const summary=await(await fetch(base+'/api/companion/image-usage')).json(); assert.equal(summary.provider,'codex'); assert.equal(summary.generatedToday,2); assert.equal(summary.quota,null);
    pipeline.mode('malformed');
    const before=pipeline.calls.filter(c=>c.method==='turn/start').length;
    assert.equal((await post('/api/companion/cover',coverRequest)).status,400);
    assert.equal(pipeline.calls.filter(c=>c.method==='turn/start').length,before+1,'invalid brief stops before image generation');
    pipeline.mode('ok');
    pipeline.output({concept:'One blue envelope',settingPeriod:'Unspecified',setting:'Station',characters:'Leila',atmosphere:'Quiet',visualMotifs:'Envelope',palette:'Blue',detailedSynopsis:'لیلا در ایستگاه است.'});
    for (const [width, height, chunk] of [[1254, 1024, 'IHDR'], [4097, 4097, 'IHDR'], [1254, 1254, 'FAKE']]) {
      const badPng = Buffer.from(png); badPng.writeUInt32BE(width, 16); badPng.writeUInt32BE(height, 20); badPng.write(chunk, 12); pipeline.imageBytes(badPng);
      const before = pipeline.calls.filter(c=>c.method==='turn/start').length;
      const rejected = await post('/api/companion/cover',coverRequest);
      assert.equal(rejected.status,400); assert.equal((await rejected.json()).error,'coverInvalid');
      assert.equal(pipeline.calls.filter(c=>c.method==='turn/start').length,before+2,'reject bad native dimensions without retry/fallback');
    }
    await post('/api/companion/codex/logout',{});
    const out=await(await fetch(base+'/api/companion/status')).json(); assert.equal(out.provider,'codex'); assert.equal(out.configured,false);
    const loggedOut=await(await fetch(base+'/api/companion/usage?account=1')).json(); assert.equal(loggedOut.codex.status,'not_signed_in'); assert.deepEqual(loggedOut.codex.windows,[]);
    assert.equal((await post('/api/companion/ask',request)).status,503,'no automatic fallback on logout');
  } finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  const ledger=JSON.parse(await readFile(join(directory,'companion-usage.json'),'utf8'));
  const images=JSON.parse(await readFile(join(directory,'image-usage.json'),'utf8'));
  assert.equal(images.calls.filter(c=>c.generated===true).length,2);
  assert.ok(images.calls.filter(c=>c.generated===true).every(c=>c.width===1254 && c.height===1254 && c.requestedWidth===1024 && c.requestedHeight===1024),'image ledger distinguishes requested from received dimensions');
  assert.ok(images.calls.filter(c=>c.generated!==true).every(c=>c.width===null && c.height===null),'failed outputs do not claim requested dimensions were received');
  assert.ok(ledger.calls.every(c=>c.provider==='codex' && c.cost.usd===null)); assert.equal(ledger.calls.filter(c=>c.model===CODEX_IMAGE_MODEL).length,5);
  for(const name of (await readdir(directory)).filter(x=>/debug|usage/.test(x))){const data=await readFile(join(directory,name),'utf8');assert.ok(!data.includes('PRIVATE_REASONING') && !data.includes('PRIVATE_MODEL_PATH'));if(name==='cover-debug.jsonl')assert.ok(!data.includes('A blue envelope beside an old railway window.'));}
  console.log('PASS: synthetic Codex CLI login shared by text/images; isolated environment, no API credentials or shell; ephemeral bounded IPC/schema/UTF-8; native image events; cancellation, quota/format failures without fallback; real companion/cover/scene handlers and unchanged K/view gates; metadata-only usage. Live login/image generation and browser UI NOT TESTED.');
} finally {await rm(directory,{recursive:true,force:true});}
