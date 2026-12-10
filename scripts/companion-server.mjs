import { createServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ProxyAgent } from 'undici';
import { randomUUID } from 'node:crypto';
import { loadCompanion, loadCover, loadI18n } from './load-companion.mjs';
import { createDebugLog, DEBUG_ID, UI_DEBUG_EVENTS } from './companion-debug.mjs';
import { createUsageLog } from './companion-usage.mjs';
import { createCoverProvider, CoverError } from './cover-provider.mjs';
import { createCoverDebugLog } from './cover-debug.mjs';
import { createChatGPT, CHATGPT_MODEL, ChatGPTError } from './chatgpt-provider.mjs';
import { createCodex } from './codex-provider.mjs';
import { createAISettings, listApiModels, validModelId } from './ai-settings.mjs';

const MAX_BODY = 100_000;
export const NVIDIA_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
async function readJson(request, maxBody = MAX_BODY) {
  const chunks = []; let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBody) throw new Error('too-large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function boundedText(response, capture) {
  const reader = response.body.getReader(); const chunks = []; let size = 0, partialCaptured = false;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length;
      if (size > 64_000) {
        chunks.push(Buffer.from(value).subarray(0, Math.max(0, 64_000 - (size - value.length))));
        await capture?.(Buffer.concat(chunks).toString('utf8'), false);
        partialCaptured = true;
        throw new Error('response-too-large');
      }
      chunks.push(Buffer.from(value));
    }
  } catch (error) {
    if (!partialCaptured && chunks.length) await capture?.(Buffer.concat(chunks).toString('utf8'), false);
    throw error;
  } finally { await reader.cancel().catch(() => {}); }
  const text = Buffer.concat(chunks).toString('utf8');
  await capture?.(text, true);
  return text;
}

// Local, single-user relay. No remote storage, arbitrary URL proxy or live test double.
export async function createCompanionServer(config = {}, dependencies = {}) {
  config = { ...config };
  const service = await loadCompanion();
  const { validIllustrationSize } = await loadCover();
  const { translator, en } = await loadI18n();
  let providerName = config.provider || (config.model ? 'ollama' : 'nvidia');
  if (!['ollama', 'openrouter', 'nvidia'].includes(providerName)) throw new Error('Choose nvidia, openrouter or ollama');
  let model = config.model?.trim() || (providerName === 'nvidia' ? NVIDIA_MODEL : providerName === 'openrouter' ? 'openrouter/free' : '');
  if (providerName === 'nvidia' && !validModelId(model)) throw new Error('Use a valid NVIDIA model ID');
  // This integration intentionally cannot select paid models or paid fallback.
  if (providerName === 'openrouter' && model !== 'openrouter/free' && !/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._:-]+:free$/.test(model)) throw new Error('OpenRouter requires openrouter/free or an explicit :free model');
  let endpoint;
  try { endpoint = new URL(config.url || 'http://127.0.0.1:11434'); }
  catch { throw new Error('Use a valid loopback Ollama origin'); }
  if (!['http:', 'https:'].includes(endpoint.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname) || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) throw new Error('Use a loopback Ollama origin');
  let configured = !!model && (providerName === 'ollama' || (typeof config.key === 'string' && config.key.trim().length > 0));
  const settings = createAISettings({ ...config, provider: providerName, model }, dependencies.settingsPath);
  if (providerName === 'openrouter' && config.key?.startsWith('nvapi-')) throw new Error('NVIDIA keys require TALEAURA_AI_PROVIDER=nvidia');
  // Opt in per relay, never globally: local Vite/status/Ollama traffic stays local.
  // Node 20 fetch does not inherit the Windows system proxy automatically.
  let dispatcher;
  if (config.proxy?.trim()) {
    try {
      const proxy = new URL(config.proxy.trim());
      if (!['http:', 'https:'].includes(proxy.protocol) || proxy.pathname !== '/' || proxy.search || proxy.hash) throw new Error();
      dispatcher = new ProxyAgent(proxy);
    } catch { throw new Error('Use an HTTP(S) proxy origin in TALEAURA_HTTPS_PROXY'); }
  }
  const proxySecrets = [];
  if (config.proxy) {
    try { const proxy = new URL(config.proxy); proxySecrets.push(config.proxy, decodeURIComponent(proxy.username), decodeURIComponent(proxy.password)); } catch { /* Never log invalid proxy text. */ }
  }
  const secrets = [config.key, config.imageKey, config.cloudflareKey, ...proxySecrets, ...(config.debugSecrets || [])];
  const debug = await createDebugLog({ enabled: config.debug === true, directory: dependencies.debugDirectory, secrets });
  const usage = await createUsageLog({ directory: dependencies.usageDirectory });
  const coverDebug = await createCoverDebugLog({ directory: dependencies.coverDebugDirectory, secrets });
  const chatgpt = await createChatGPT({ dispatcher }, { directory: dependencies.authDirectory || dependencies.usageDirectory, ...(dependencies.chatgpt || {}) });
  const codex = await createCodex({ executable: config.codexExecutable, proxy: config.proxy, model: config.codexModel }, dependencies.codex || {});
  const selectedProvider = () => ['chatgpt', 'codex'].includes(chatgpt.status().mode) ? chatgpt.status().mode : providerName;
  let covers = await createCoverProvider({ ...config, model, provider: providerName, chatgpt, codex }, dependencies, usage, dispatcher, coverDebug);
  const origins = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173']);
  const coverClientEvents = new Set(['client.image_decoded', 'client.cover_saved', 'client.cover_rendered', 'client.cover_failed']);
  const coverErrors = new Set(['coverSetup', 'coverNoText', 'coverInvalid', 'coverUnavailable', 'coverInterrupted', 'chatRateLimit', 'chatCredentials', 'chatGatewayDenied', 'chatProviderDenied', 'chatModelUnavailable', 'chatBusy', 'chatTimeout', 'gptSignInRequired', 'gptPermissionRequired', 'gptStorageError', 'codexModelUnavailable', 'codexReasoningUnavailable', 'codexCatalogUnavailable', 'codexMissing', 'codexUnavailable', 'codexImageUnavailable', 'codexChatGPTRequired']);
  let busy = false, authBusy = false;
  const provider = dependencies.provider || (async (messages, signal, traceId, attemptId, attempt, selected) => {
    if (selected === 'chatgpt' || selected === 'codex') {
      try {
        return await (selected === 'codex' ? codex : chatgpt).complete(messages, service.modelResponseFormat(messages), 'answer', signal, {
          request: body => debug.write(traceId, 'provider.request', { attempt, provider: selected, transport: selected === 'codex' ? 'codex-cli-stdio' : 'https-responses', body }),
          headers: status => usage.response(attemptId, selected, status, null),
          usage: data => usage.response(attemptId, selected, selected === 'codex' ? null : 200, data),
          content: text => debug.write(traceId, 'provider.response_body', { attempt, provider: selected, complete: true, body: { output_text: text } }),
        });
      } catch (error) { if (error instanceof ChatGPTError) throw new service.CompanionError(error.key, error.reason); throw error; }
    }
    const remote = providerName !== 'ollama';
    const url = providerName === 'nvidia' ? 'https://integrate.api.nvidia.com/v1/chat/completions' : providerName === 'openrouter' ? 'https://openrouter.ai/api/v1/chat/completions' : new URL('/api/chat', endpoint);
    const body = providerName === 'ollama' ? { model, messages, stream: false, format: 'json', options: { temperature: 0.1, num_predict: 1000, num_ctx: 16384 } }
      : { model, messages, stream: false, response_format: providerName === 'nvidia' ? service.modelResponseFormat(messages) : { type: 'json_object' }, max_tokens: 1200, temperature: 0.1,
        ...(providerName === 'nvidia' ? { chat_template_kwargs: { enable_thinking: false } }
          : { provider: { require_parameters: true, data_collection: 'deny', max_price: { prompt: 0, completion: 0 } } }) };
    await debug.write(traceId, 'provider.request', { attempt, provider: providerName, url: String(url), method: 'POST', body });
    const response = await (dependencies.fetch || fetch)(url, {
      method: 'POST', signal, redirect: 'error', headers: { 'Content-Type': 'application/json', ...(config.key ? { Authorization: `Bearer ${config.key}` } : {}) },
      body: JSON.stringify(body), ...(remote && dispatcher ? { dispatcher } : {}),
    });
    await usage.response(attemptId, providerName, response.status, null);
    const metadata = { attempt, status: response.status, contentType: response.headers.get('content-type'), server: response.headers.get('server'), requestId: response.headers.get('x-request-id') };
    await debug.write(traceId, 'provider.response_headers', metadata);
    const capture = debug.status() === 'enabled' ? async (text, complete) => {
      let payload;
      try { payload = JSON.parse(text); } catch { payload = { rawText: text }; }
      await debug.write(traceId, 'provider.response_body', { ...metadata, complete, body: payload });
    } : undefined;
    if (!response.ok) {
      // Content capture is an explicit local-debug exception; never forward it.
      if (capture) { try { await boundedText(response, capture); } catch { /* Failure is captured/classified below. */ } }
      else await response.body?.cancel().catch(() => {});
      if (response.status === 429) throw new service.CompanionError('chatRateLimit');
      if (response.status === 401 || response.status === 402) throw new service.CompanionError('chatCredentials');
      if (response.status === 403) {
        // An HTML edge/gateway denial is not an API entitlement diagnosis.
        // Do not log or forward the response body: it may contain private data.
        const gateway = response.headers.get('content-type')?.toLowerCase().includes('text/html');
        await response.body?.cancel().catch(() => {});
        console.warn(`[companion] ${providerName}: HTTP 403 (${gateway ? 'gateway_html' : 'api_denied'})`);
        throw new service.CompanionError(gateway ? 'chatGatewayDenied' : 'chatProviderDenied');
      }
      if (response.status === 404) throw new service.CompanionError('chatModelUnavailable');
      throw new Error('provider-unavailable');
    }
    const data = JSON.parse(await boundedText(response, capture));
    await usage.response(attemptId, providerName, response.status, data);
    if (data.error) throw new Error('provider-unavailable');
    if (remote && data.choices?.[0]?.finish_reason === 'length') throw new service.CompanionError('chatInvalidAnswer', 'truncated');
    try { return JSON.parse(remote ? data.choices?.[0]?.message?.content : data.message.content); }
    catch { throw new service.CompanionError('chatInvalidAnswer', 'format'); }
  });
  const server = createServer(async (req, res) => {
    const send = (status, data) => {
      if (!res.destroyed) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(data)); }
    };
    // Host checking blocks DNS rebinding; Origin + JSON blocks cross-site POSTs.
    if (!/^((127\.0\.0\.1)|(localhost)):\d+$/.test(req.headers.host || '')) return send(403, { error: 'chatUnavailable' });
    if (['/api/companion/usage', '/api/companion/usage?account=1'].includes(req.url) && req.method === 'GET') {
      const account = req.url.endsWith('?account=1') ? selectedProvider() === 'codex' ? await codex.usage() : { status: 'inactive', checkedAt: null, windows: [], lifetimeTokens: null } : null;
      return send(200, { ...usage.summary(), activeProvider: selectedProvider(), codex: account });
    }
    if (req.url === '/api/companion/status' && req.method === 'GET') {
      if (selectedProvider() === 'codex') await codex.check();
      return send(200, { service: 'taleaura-companion', configured: selectedProvider() === 'codex' ? codex.status().configured : selectedProvider() === 'chatgpt' ? chatgpt.status().configured : configured, provider: selectedProvider(), model: selectedProvider() === 'codex' ? codex.status().model : selectedProvider() === 'chatgpt' ? CHATGPT_MODEL : model, coversConfigured: covers.configured, ...(debug.requested ? { debugLog: debug.status() } : {}) });
    }
    if (req.url === '/api/companion/settings' && req.method === 'GET') return send(200, { ...settings.snapshot(), busy: busy || authBusy });
    if (['/api/companion/settings', '/api/companion/settings/models'].includes(req.url) && req.method === 'POST') {
      if (!origins.has(req.headers.origin) || req.headers['content-type'] !== 'application/json') return send(403, { error: 'chatUnavailable' });
      if (busy || authBusy || chatgpt.status().pending || codex.status().pending || codex.status().checking) return send(409, { error: 'chatBusy' });
      authBusy = true;
      try {
        const input = await readJson(req, 6000);
        if (req.url.endsWith('/models')) {
          if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => !['provider', 'key'].includes(k)) || (input.key !== undefined && typeof input.key !== 'string')) throw new ChatGPTError('aiSettingsInvalid');
          const key = input.key?.trim() || settings.profile(input.provider)?.key || '';
          return send(200, { models: await listApiModels(input.provider, key, dependencies.fetch || fetch, dispatcher) });
        }
        const prepared = settings.prepare(input);
        if (prepared.codexModel) {
          codex.validateModel(prepared.codexModel);
          await settings.save(prepared);
          codex.selectModel(prepared.codexModel);
        } else {
          // Add new secrets before any provider can use them, including old
          // retained journal redactions. Saving itself never sends inference.
          debug.addSecret(prepared.key); coverDebug.addSecret(prepared.key);
          const nextConfig = { ...config, provider: prepared.provider, model: prepared.model, key: prepared.key, chatgpt, codex };
          const nextCovers = await createCoverProvider(nextConfig, { ...dependencies, imageUsage: covers.imageUsage }, usage, dispatcher, coverDebug);
          await settings.save(prepared);
          await covers.imageUsage.flush();
          config = nextConfig; providerName = prepared.provider; model = prepared.model; configured = !!prepared.key;
          covers = nextCovers;
        }
        return send(200, { ...settings.snapshot(), codexModel: codex.status().model });
      } catch (error) { return send(400, { error: error instanceof ChatGPTError ? error.key : 'aiSettingsStorage' }); }
      finally { authBusy = false; }
    }
    if (req.url === '/api/companion/codex/status' && req.method === 'GET') return send(200, { ...await codex.check(), busy: busy || authBusy });
    if (req.url?.startsWith('/api/companion/codex/') && req.method === 'POST') {
      if (!origins.has(req.headers.origin) || req.headers['content-type'] !== 'application/json') return send(403, { error: 'chatUnavailable' });
      if (busy || authBusy) return send(409, { error: 'chatBusy' });
      authBusy = true;
      try {
        const input = await readJson(req, 1000);
        if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length) return send(400, { error: 'chatInvalidRequest' });
        if (selectedProvider() !== 'codex') return send(400, { error: 'codexSelectFirst' });
        if (req.url === '/api/companion/codex/login') return send(200, await codex.login());
        if (req.url === '/api/companion/codex/cancel') { await codex.cancel(); return send(200, codex.status()); }
        if (req.url === '/api/companion/codex/logout') { await codex.logout(); return send(200, codex.status()); }
        if (req.url === '/api/companion/codex/models') return send(200, await codex.refreshModels());
        return send(404, { error: 'chatUnavailable' });
      } catch (error) { return send(400, { error: error instanceof ChatGPTError ? error.key : 'codexUnavailable' }); }
      finally { authBusy = false; }
    }
    if (req.url === '/api/companion/chatgpt/status' && req.method === 'GET') return send(200, { ...chatgpt.status(), configuredProvider: providerName, imageProvider: config.imageProvider || 'nvidia', busy: busy || authBusy });
    // The local launch binds OAuth to an HttpOnly cookie on the exact callback
    // host, including when Vite itself is visited through localhost.
    if ((req.url?.startsWith('/auth/launch?') || req.url?.startsWith('/auth/callback?')) && req.method === 'GET') {
      const callback = new URL(req.url, 'http://127.0.0.1');
      const html = (ok, key) => {
        const escape = text => String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
        const copy = lang => { const t = translator(lang); return `<section lang="${lang}" dir="${lang === 'fa' ? 'rtl' : 'ltr'}"><h1>${escape(t(ok ? 'gptSignedIn' : 'gptLoginIncomplete'))}</h1><p>${escape(t('gptReturnSettings'))}</p>${key ? `<p>${escape(t(key in en ? key : 'gptSignInFailed'))}</p>` : ''}</section>`; };
        res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", 'X-Content-Type-Options': 'nosniff',
          'Set-Cookie': 'taleaura_oauth=; HttpOnly; SameSite=Lax; Path=/auth; Max-Age=0' });
        res.end(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>TaleAura · ChatGPT</title>${copy('fa')}${copy('en')}</html>`);
      };
      try {
        if (callback.pathname === '/auth/launch') {
          const launch = chatgpt.launch(callback.searchParams.get('ticket'));
          res.writeHead(302, { Location: launch.url, 'Set-Cookie': `taleaura_oauth=${launch.cookie}; HttpOnly; SameSite=Lax; Path=/auth; Max-Age=600`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); res.end(); return;
        }
        const cookie = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('taleaura_oauth='))?.slice('taleaura_oauth='.length);
        if (authBusy) { html(false, 'chatBusy'); return; }
        authBusy = true;
        try { await chatgpt.callback(callback.searchParams, cookie); html(true); return; }
        finally { authBusy = false; }
      } catch (error) { html(false, error instanceof ChatGPTError ? error.key : 'gptSignInFailed'); return; }
    }
    if (req.url?.startsWith('/api/companion/chatgpt/') && req.method === 'POST') {
      if (!origins.has(req.headers.origin) || req.headers['content-type'] !== 'application/json') return send(403, { error: 'chatUnavailable' });
      if (busy || authBusy) return send(409, { error: 'chatBusy' });
      authBusy = true;
      try {
        const input = await readJson(req, 1000);
        if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => !['accountId', 'mode'].includes(k))) return send(400, { error: 'chatInvalidRequest' });
        if (req.url === '/api/companion/chatgpt/login') return send(200, await chatgpt.start(`http://127.0.0.1:${server.address().port}`, input.accountId));
        if (req.url === '/api/companion/chatgpt/cancel') { chatgpt.cancel(); return send(200, chatgpt.status()); }
        if (req.url === '/api/companion/chatgpt/select') return send(200, await chatgpt.select(input.mode, input.accountId));
        if (req.url === '/api/companion/chatgpt/models') return send(200, await chatgpt.refreshModels());
        if (req.url === '/api/companion/chatgpt/logout') return send(200, await chatgpt.logout());
        if (req.url === '/api/companion/chatgpt/welcome') return send(200, await chatgpt.welcome());
        return send(404, { error: 'chatUnavailable' });
      } catch (error) { return send(400, { error: error instanceof ChatGPTError ? error.key : 'gptSignInFailed' }); }
      finally { authBusy = false; }
    }
    if (req.url === '/api/companion/image-usage' && req.method === 'GET') return send(200, covers.imageUsage.summary());
    if (!['/api/companion/ask', '/api/companion/debug', '/api/companion/cover', '/api/companion/scene', '/api/companion/image-outcome', '/api/companion/cover-debug'].includes(req.url) || req.method !== 'POST') return send(404, { error: 'chatUnavailable' });
    if (!origins.has(req.headers.origin) || req.headers['content-type'] !== 'application/json') return send(403, { error: 'chatUnavailable' });
    if (req.url === '/api/companion/image-outcome') {
      try {
        const report = await readJson(req, 1000);
        if (!report || !DEBUG_ID.test(report.traceId || '') || !['decoded', 'saved', 'rendered', 'discarded', 'failed'].includes(report.event) || Object.keys(report).some(k => !['traceId', 'event'].includes(k))) return send(400, { error: 'chatInvalidRequest' });
        await covers.imageUsage.client(report.traceId, report.event); return send(200, { saved: covers.imageUsage.summary().status === 'enabled' });
      } catch { return send(400, { error: 'chatInvalidRequest' }); }
    }
    if (req.url === '/api/companion/debug') {
      if (!debug.requested) return send(404, { error: 'chatUnavailable' });
      try {
        const report = await readJson(req);
        if (!report || typeof report.traceId !== 'string' || !DEBUG_ID.test(report.traceId) || !UI_DEBUG_EVENTS.has(report.event)) return send(400, { error: 'chatInvalidRequest' });
        await debug.write(report.traceId, report.event, report.data);
        return send(debug.status() === 'enabled' ? 200 : 503, { saved: debug.status() === 'enabled' });
      } catch { return send(400, { error: 'chatInvalidRequest' }); }
    }
    if (req.url === '/api/companion/cover-debug') {
      try {
        const report = await readJson(req, 4_000);
        if (!report || typeof report.traceId !== 'string' || !DEBUG_ID.test(report.traceId) || !coverClientEvents.has(report.event) || !report.data || typeof report.data !== 'object') return send(400, { error: 'chatInvalidRequest' });
        const { mime, width, height, error } = report.data;
        if (report.event === 'client.cover_failed') {
          if (!coverErrors.has(error) || Object.keys(report.data).some(key => key !== 'error')) return send(400, { error: 'chatInvalidRequest' });
        } else if (!['image/png', 'image/jpeg'].includes(mime) || !validIllustrationSize(width, height, 'codex/builtin-image-generation') || Object.keys(report.data).some(key => !['mime', 'width', 'height'].includes(key))) return send(400, { error: 'chatInvalidRequest' });
        await coverDebug.write(report.traceId, report.event, report.data);
        await covers.imageUsage.client(report.traceId, ({ 'client.image_decoded': 'decoded', 'client.cover_saved': 'saved', 'client.cover_rendered': 'rendered', 'client.cover_failed': 'failed' })[report.event]);
        return send(coverDebug.status() === 'enabled' ? 200 : 503, { saved: coverDebug.status() === 'enabled' });
      } catch { return send(400, { error: 'chatInvalidRequest' }); }
    }
    const isCover = req.url === '/api/companion/cover';
    const isScene = req.url === '/api/companion/scene';
    const isMedia = isCover || isScene;
    const requestProvider = selectedProvider();
    if (requestProvider === 'codex') await codex.check();
    const requestModel = requestProvider === 'codex' ? codex.status().model : requestProvider === 'chatgpt' ? CHATGPT_MODEL : model;
    const gptStatus = requestProvider === 'codex' ? codex.status() : requestProvider === 'chatgpt' ? chatgpt.status() : null;
    if (isMedia ? !covers.configured : !(gptStatus ? gptStatus.configured : configured)) {
      const error = gptStatus && !gptStatus.configured
        ? ['gptStorageError', 'codexModelUnavailable', 'codexReasoningUnavailable', 'codexCatalogUnavailable', 'codexMissing', 'codexUnavailable', 'codexChatGPTRequired'].includes(gptStatus.error) ? gptStatus.error : gptStatus.connected ? 'chatModelUnavailable' : 'gptSignInRequired'
        : requestProvider === 'codex' && isMedia ? 'codexImageUnavailable' : isMedia ? 'coverSetup' : 'chatSetup';
      return send(503, { error });
    }
    if (busy || authBusy) return send(429, { error: 'chatBusy' });
    busy = true;
    const clientId = req.headers['x-taleaura-debug-id'];
    const traceId = typeof clientId === 'string' && DEBUG_ID.test(clientId) ? clientId : randomUUID();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), isMedia ? 180_000 : 90_000);
    const disconnected = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', disconnected);
    let attempt = 0, attemptId;
    try {
      if (isScene) {
        const input = await readJson(req, 250_000);
        if (input?.purpose !== 'reading_scene') throw new CoverError('sceneInvalid');
        // Scene context never enters the whole-book cover prompt journal.
        const result = await covers.run(input, controller.signal, traceId);
        if (!controller.signal.aborted) send(200, result);
        return;
      }
      if (isCover) {
        // Full-book cover data stays out of companion debug/history/memory.
        const input = await readJson(req, 400_000);
        if (input?.purpose !== 'whole_book_cover') throw new CoverError('coverInvalid');
        const coverId = req.headers['x-taleaura-cover-trace'];
        const coverTrace = typeof coverId === 'string' && DEBUG_ID.test(coverId) ? coverId : traceId;
        await coverDebug.write(coverTrace, 'job.started', { model: requestModel, imageModel: covers.imageModel, coverage: input?.coverage });
        const result = await covers.run(input, controller.signal, coverTrace);
        if (!controller.signal.aborted) send(200, result);
        return;
      }
      const input = await readJson(req);
      await debug.write(traceId, 'relay.request', { provider: requestProvider, input });
      const request = service.validateRequest(input);
      const answer = await service.askCompanion(request, async (messages, signal) => {
        // All attempts share the request deadline and AbortSignal. Never dispatch
        // another call after cancellation, even if a local write was slow.
        if (signal.aborted) throw new service.CompanionError('chatStale');
        attemptId = await usage.start({ traceId, attempt: ++attempt, provider: requestProvider, model: requestModel });
        await debug.write(traceId, 'model.messages', { attempt, messages });
        if (signal.aborted) { await usage.finish(attemptId, { transport: 'cancelled_before_dispatch', validation: 'not_validated' }); throw new service.CompanionError('chatStale'); }
        let output;
        try { output = await provider(messages, signal, traceId, attemptId, attempt, requestProvider); }
        catch (error) { await usage.finish(attemptId, { transport: signal.aborted ? 'aborted' : 'failed', validation: 'not_validated' }); throw error; }
        await usage.finish(attemptId, { transport: 'response' });
        await debug.write(traceId, 'model.output', { attempt, output });
        return output;
      }, controller.signal, undefined, { overlapRepairs: 2, onOverlapRejection: async (failedAttempt, retrying) => {
        await usage.finish(attemptId, { validation: 'rejected_overlap' });
        await debug.write(traceId, 'validation.rejected', { attempt: failedAttempt, reason: 'overlap', retrying });
      } });
      await usage.finish(attemptId, { validation: 'accepted' });
      await debug.write(traceId, 'validation.accepted', { identity: request.identity, answer });
      await debug.write(traceId, 'relay.response', { status: 200, identity: request.identity, answer });
      send(200, { identity: request.identity, answer });
    } catch (error) {
      if (isScene) {
        const key = controller.signal.aborted ? 'chatTimeout' : error instanceof CoverError ? error.key === 'coverInvalid' ? 'sceneInvalid' : error.key : 'sceneInvalid';
        send(key === 'sceneInvalid' ? 400 : 502, { error: key }); return;
      }
      if (isCover) {
        const key = controller.signal.aborted ? 'chatTimeout' : error instanceof CoverError ? error.key : 'coverUnavailable';
        const coverId = req.headers['x-taleaura-cover-trace'];
        const coverTrace = typeof coverId === 'string' && DEBUG_ID.test(coverId) ? coverId : traceId;
        await coverDebug.write(coverTrace, 'job.failed', { error: key, reason: error instanceof CoverError ? error.reason : undefined });
        send(key === 'coverInvalid' ? 400 : 502, { error: key }); return;
      }
      if (attemptId) await usage.finish(attemptId, { validation: error instanceof service.CompanionError && error.key === 'chatInvalidAnswer' ? `rejected_${error.reason || 'schema'}` : 'not_validated' });
      if (error instanceof service.CompanionError && error.key === 'chatInvalidAnswer') console.warn(`[companion] ${providerName}: answer rejected (${error.reason || 'schema'})`);
      const key = error instanceof service.CompanionError && ['chatInvalidAnswer', 'chatInvalidRequest', 'chatRateLimit', 'chatCredentials', 'chatProviderDenied', 'chatGatewayDenied', 'chatModelUnavailable', 'gptSignInRequired', 'gptPermissionRequired', 'gptStorageError', 'codexModelUnavailable', 'codexReasoningUnavailable', 'codexCatalogUnavailable', 'codexMissing', 'codexUnavailable', 'codexChatGPTRequired', 'codexImageUnavailable'].includes(error.key) ? error.key : controller.signal.aborted ? 'chatTimeout' : 'chatUnavailable';
      await debug.write(traceId, 'relay.rejected', { error: key, reason: error instanceof service.CompanionError ? error.reason : undefined, exceptionType: error?.name, networkCode: error?.cause?.code, aborted: controller.signal.aborted, deliveryPossible: !res.destroyed });
      send(key === 'chatInvalidRequest' ? 400 : 502, { error: key, ...(key === 'chatInvalidAnswer' ? { reason: error.reason || 'schema' } : {}) });
    } finally { clearTimeout(timeout); res.off('close', disconnected); busy = false; }
  });
  server.once('close', () => { codex.close(); chatgpt.close(); void dispatcher?.destroy().catch(() => {}); void debug.flush(); void usage.flush(); void coverDebug.flush(); void covers.imageUsage.flush(); });
  return server;
}

export async function createConfiguredCompanionServer() {
  try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch (error) { if (error.code !== 'ENOENT') throw new Error('Unable to read local environment configuration'); }
  // Explicit selection wins; preserve older provider-specific configurations.
  const provider = process.env.TALEAURA_AI_PROVIDER || (process.env.TALEAURA_NVIDIA_API_KEY || process.env.NVIDIA_API_KEY ? 'nvidia' : process.env.TALEAURA_OLLAMA_MODEL ? 'ollama' : process.env.TALEAURA_OPENROUTER_API_KEY ? 'openrouter' : 'nvidia');
  return createCompanionServer({ provider, url: process.env.TALEAURA_OLLAMA_URL, proxy: process.env.TALEAURA_HTTPS_PROXY, debug: process.env.TALEAURA_DEBUG_LOG === '1',
    codexModel: process.env.TALEAURA_CODEX_MODEL,
    apiProfiles: {
      nvidia: { model: process.env.TALEAURA_NVIDIA_MODEL || NVIDIA_MODEL, key: process.env.TALEAURA_NVIDIA_API_KEY ?? process.env.NVIDIA_API_KEY ?? '' },
      openrouter: { model: process.env.TALEAURA_OPENROUTER_MODEL || 'openrouter/free', key: process.env.TALEAURA_OPENROUTER_API_KEY || '' },
    },
    codexExecutable: process.env.TALEAURA_CODEX_CLI,
    imageKey: process.env.TALEAURA_NVIDIA_IMAGE_API_KEY,
    imageProvider: process.env.TALEAURA_IMAGE_PROVIDER,
    cloudflareKey: process.env.TALEAURA_CLOUDFLARE_API_TOKEN,
    cloudflareAccountId: process.env.TALEAURA_CLOUDFLARE_ACCOUNT_ID,
    debugSecrets: [process.env.TALEAURA_NVIDIA_API_KEY, process.env.NVIDIA_API_KEY, process.env.TALEAURA_OPENROUTER_API_KEY, process.env.TALEAURA_OLLAMA_API_KEY],
    model: provider === 'nvidia' ? process.env.TALEAURA_NVIDIA_MODEL : provider === 'openrouter' ? process.env.TALEAURA_OPENROUTER_MODEL : process.env.TALEAURA_OLLAMA_MODEL,
    key: provider === 'nvidia' ? process.env.TALEAURA_NVIDIA_API_KEY ?? process.env.NVIDIA_API_KEY : provider === 'openrouter' ? process.env.TALEAURA_OPENROUTER_API_KEY : process.env.TALEAURA_OLLAMA_API_KEY }, { settingsPath: fileURLToPath(new URL('../.env', import.meta.url)) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await createConfiguredCompanionServer();
  server.listen(8787, '127.0.0.1', () => console.log('TaleAura local companion relay: 127.0.0.1:8787'));
}
