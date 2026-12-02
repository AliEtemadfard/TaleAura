import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { loadCompanion } from './load-companion.mjs';

const MAX_BODY = 100_000;
async function readJson(request) {
  const chunks = []; let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('too-large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function boundedResponse(response) {
  const reader = response.body.getReader(); const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length;
      if (size > 64_000) throw new Error('response-too-large');
      chunks.push(Buffer.from(value));
    }
  } finally { await reader.cancel().catch(() => {}); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// Local, single-user relay. No remote storage, arbitrary URL proxy or live test double.
export async function createCompanionServer(config = {}, dependencies = {}) {
  const service = await loadCompanion();
  const providerName = config.provider || (config.model ? 'ollama' : 'openrouter');
  if (!['ollama', 'openrouter'].includes(providerName)) throw new Error('Choose openrouter or ollama');
  const model = config.model?.trim() || (providerName === 'openrouter' ? 'openrouter/free' : '');
  // This integration intentionally cannot select paid models or paid fallback.
  if (providerName === 'openrouter' && model !== 'openrouter/free' && !/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._:-]+:free$/.test(model)) throw new Error('OpenRouter requires openrouter/free or an explicit :free model');
  let endpoint;
  try { endpoint = new URL(config.url || 'http://127.0.0.1:11434'); }
  catch { throw new Error('Use a valid loopback Ollama origin'); }
  if (!['http:', 'https:'].includes(endpoint.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname) || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) throw new Error('Use a loopback Ollama origin');
  const configured = !!model && (providerName === 'ollama' || (typeof config.key === 'string' && config.key.trim().length > 0));
  const origins = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173']);
  let busy = false;
  const provider = dependencies.provider || (async (messages, signal) => {
    const remote = providerName === 'openrouter';
    const response = await (dependencies.fetch || fetch)(remote ? 'https://openrouter.ai/api/v1/chat/completions' : new URL('/api/chat', endpoint), {
      method: 'POST', signal, redirect: 'error', headers: { 'Content-Type': 'application/json', ...(config.key ? { Authorization: `Bearer ${config.key}` } : {}) },
      body: JSON.stringify(remote ? { model, messages, stream: false, response_format: { type: 'json_object' }, max_tokens: 1200, temperature: 0.1,
        provider: { require_parameters: true, data_collection: 'deny', max_price: { prompt: 0, completion: 0 } } }
        : { model, messages, stream: false, format: 'json', options: { temperature: 0.1, num_predict: 1000, num_ctx: 16384 } }),
    });
    if (!response.ok) {
      if (response.status === 429) throw new service.CompanionError('chatRateLimit');
      if (response.status === 401 || response.status === 402) throw new service.CompanionError('chatCredentials');
      throw new Error('provider-unavailable');
    }
    const data = await boundedResponse(response);
    if (data.error) throw new Error('provider-unavailable');
    return JSON.parse(remote ? data.choices?.[0]?.message?.content : data.message.content);
  });
  return createServer(async (req, res) => {
    const send = (status, data) => {
      if (!res.destroyed) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(data)); }
    };
    // Host checking blocks DNS rebinding; Origin + JSON blocks cross-site POSTs.
    if (!/^((127\.0\.0\.1)|(localhost)):\d+$/.test(req.headers.host || '')) return send(403, { error: 'chatUnavailable' });
    if (req.url === '/api/companion/status' && req.method === 'GET') return send(200, { configured, provider: providerName });
    if (req.url !== '/api/companion/ask' || req.method !== 'POST') return send(404, { error: 'chatUnavailable' });
    if (!origins.has(req.headers.origin) || req.headers['content-type'] !== 'application/json') return send(403, { error: 'chatUnavailable' });
    if (!configured) return send(503, { error: 'chatSetup' });
    if (busy) return send(429, { error: 'chatBusy' });
    busy = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90_000);
    const disconnected = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', disconnected);
    try {
      const request = service.validateRequest(await readJson(req));
      const answer = await service.askCompanion(request, provider, controller.signal);
      send(200, { identity: request.identity, answer });
    } catch (error) {
      const key = error instanceof service.CompanionError && ['chatInvalidAnswer', 'chatInvalidRequest', 'chatRateLimit', 'chatCredentials'].includes(error.key) ? error.key : controller.signal.aborted ? 'chatTimeout' : 'chatUnavailable';
      send(key === 'chatInvalidRequest' ? 400 : 502, { error: key });
    } finally { clearTimeout(timeout); res.off('close', disconnected); busy = false; }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.loadEnvFile('.env'); } catch (error) { if (error.code !== 'ENOENT') throw new Error('Unable to read local environment configuration'); }
  // Preserve old Ollama-only .env files; new examples default to free remote API.
  const provider = process.env.TALEAURA_AI_PROVIDER || (process.env.TALEAURA_OLLAMA_MODEL ? 'ollama' : 'openrouter');
  const server = await createCompanionServer({ provider, url: process.env.TALEAURA_OLLAMA_URL,
    model: provider === 'openrouter' ? process.env.TALEAURA_OPENROUTER_MODEL : process.env.TALEAURA_OLLAMA_MODEL,
    key: provider === 'openrouter' ? process.env.TALEAURA_OPENROUTER_API_KEY : process.env.TALEAURA_OLLAMA_API_KEY });
  server.listen(8787, '127.0.0.1', () => console.log('TaleAura local companion relay: 127.0.0.1:8787 (no document/request logging)'));
}
