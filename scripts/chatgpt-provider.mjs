import { createHash, createPublicKey, randomBytes, randomUUID, timingSafeEqual, verify } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { credentialStorage } from './chatgpt-storage.mjs';

export const CHATGPT_MODEL = 'gpt-6-luna';
export const CHATGPT_EFFORT = Object.freeze({ answer: 'medium', scene_plan: 'medium', cover_brief: 'low' });
const ISSUER = 'https://auth.openai.com';
const TOKEN_URL = `${ISSUER}/api/accounts/oauth/token`;
const RESOURCE = 'https://api.openai.com/v1';
const SCOPES = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const random = () => randomBytes(32).toString('base64url');
const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const permitted = account => account?.accessToken && ['resource.invoke', 'chatgpt.tokens.use.direct'].every(s => account.scopes.includes(s));
export class ChatGPTError extends Error { constructor(key, reason) { super(key); this.key = key; this.reason = reason; } }
const fail = (key = 'gptSignInFailed', reason) => { throw new ChatGPTError(key, reason); };

async function limitedJson(response, max = 256_000) {
  if (!response.ok) {
    const status = response.status;
    const html = response.headers.get('content-type')?.includes('text/html');
    await response.body?.cancel().catch(() => {});
    fail(status === 429 ? 'chatRateLimit' : status === 401 ? 'gptSignInRequired' : status === 403 ? html ? 'chatGatewayDenied' : 'chatProviderDenied' : status === 404 ? 'chatModelUnavailable' : 'chatUnavailable');
  }
  const reader = response.body?.getReader();
  if (!reader) fail('chatUnavailable');
  const chunks = []; let size = 0;
  try {
    while (true) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > max) fail('chatUnavailable'); chunks.push(Buffer.from(value)); }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { await reader.cancel().catch(() => {}); }
}

export async function createChatGPT(config = {}, dependencies = {}) {
  const storage = dependencies.storage || credentialStorage(dependencies.directory || fileURLToPath(new URL('../.local', import.meta.url)));
  const fetcher = dependencies.fetch || fetch;
  let state, unavailable = false, pending = null, epoch = 0, refresh = null, mutation = Promise.resolve();
  let lastError = null;
  try {
    state = await storage.read();
    if (state && (state.version !== 1 || !/^urn:uuid:[a-f0-9-]{36}$/.test(state.hostId) || !Array.isArray(state.accounts) || state.accounts.length > 12 || !['configured', 'chatgpt', 'codex'].includes(state.mode) || state.accounts.some(a => !a || typeof a.id !== 'string' || typeof a.clientId !== 'string' || typeof a.subject !== 'string' || !Array.isArray(a.scopes)))) throw new Error('credential-storage');
  } catch { unavailable = true; state = null; }
  state ||= { version: 1, hostId: `urn:uuid:${randomUUID()}`, mode: unavailable ? 'chatgpt' : 'configured', activeId: null, accounts: [], welcomed: false };
  const selected = () => state.accounts.find(a => a.id === state.activeId);
  const save = async next => { if (unavailable) fail('gptStorageError'); await storage.write(next).catch(() => fail('gptStorageError')); state = next; };
  const serial = work => { const task = mutation.then(work); mutation = task.catch(() => {}); return task; };
  const options = signal => ({ signal: signal || AbortSignal.timeout(20_000), redirect: 'error', ...(config.dispatcher ? { dispatcher: config.dispatcher } : {}) });
  const authSignal = signal => signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000);
  async function get(url, token, signal) { return limitedJson(await fetcher(url, { ...options(authSignal(signal)), headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } })); }
  async function tokenPost(params, signal) {
    const response = await fetcher(TOKEN_URL, { ...options(authSignal(signal)), method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(params).toString() });
    if (response.status === 400) {
      // Only a bounded, whitelisted OAuth error code is inspected, never logged.
      const data = await limitedJson(new Response(response.body, { status: 200, headers: response.headers }), 16_000);
      fail(data?.error === 'invalid_grant' ? 'gptSignInRequired' : data?.error === 'invalid_scope' ? 'gptPermissionRequired' : 'gptSignInFailed');
    }
    return limitedJson(response);
  }
  async function validateIdToken(token, clientId, nonce, subject, signal) {
    if (typeof token !== 'string' || token.length > 32_000) fail();
    const parts = token.split('.'); if (parts.length !== 3) fail();
    let header, claims;
    try { header = JSON.parse(Buffer.from(parts[0], 'base64url')); claims = JSON.parse(Buffer.from(parts[1], 'base64url')); } catch { fail(); }
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.crit) fail();
    const jwks = await get(`${ISSUER}/.well-known/jwks.json`, undefined, signal);
    const keys = jwks?.keys?.filter(k => k.kid === header.kid && k.kty === 'RSA' && (!k.use || k.use === 'sig') && (!k.alg || k.alg === 'RS256'));
    if (keys?.length !== 1 || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: keys[0], format: 'jwk' }), Buffer.from(parts[2], 'base64url'))) fail();
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== ISSUER || !(Array.isArray(claims.aud) ? claims.aud.includes(clientId) && claims.azp === clientId : claims.aud === clientId) || !Number.isSafeInteger(claims.exp) || claims.exp <= now || (claims.nbf && claims.nbf > now + 30) || (claims.iat && claims.iat > now + 30) || typeof claims.sub !== 'string' || !claims.sub || (nonce && !equal(claims.nonce, nonce)) || (subject && claims.sub !== subject)) fail();
    return claims;
  }
  function credentials(data, old = {}) {
    if (data.token_type?.toLowerCase() !== 'bearer' || typeof data.access_token !== 'string' || !data.access_token || typeof data.refresh_token !== 'string' || !data.refresh_token || !Number.isFinite(data.expires_in) || data.expires_in <= 0) fail();
    const scopes = typeof data.scope === 'string' ? data.scope.split(/\s+/).filter(Boolean) : old.scopes || [];
    if (!['resource.invoke', 'chatgpt.tokens.use.direct'].every(s => scopes.includes(s))) fail('gptPermissionRequired');
    return { accessToken: data.access_token, refreshToken: data.refresh_token, idToken: data.id_token || old.idToken,
      scopes, expiresAt: Date.now() + data.expires_in * 1000, earliestRefreshAt: Number.isFinite(data.earliest_refresh_at) ? data.earliest_refresh_at * 1000 : 0 };
  }
  async function catalog(account, signal) {
    const data = await get(`${RESOURCE}/models`, account.accessToken, signal);
    if (!Array.isArray(data.models)) fail('chatUnavailable');
    return data.models.some(m => m.slug === CHATGPT_MODEL && m.visibility === 'list');
  }
  function status() {
    const account = selected();
    return { mode: state.mode, model: CHATGPT_MODEL, reasoning: CHATGPT_EFFORT, activeId: state.activeId,
      connected: !!permitted(account), modelAvailable: account?.modelAvailable === true,
      configured: !unavailable && !!permitted(account) && account.modelAvailable === true,
      accounts: state.accounts.map(a => ({ id: a.id, label: a.email || 'ChatGPT', registration: a.id.slice(0, 8), connected: !!permitted(a) })),
      pending: !!pending, error: unavailable ? 'gptStorageError' : lastError, welcome: state.welcomed !== true && !!permitted(account) };
  }
  async function access(signal) {
    if (unavailable) fail('gptStorageError');
    const account = selected(), version = epoch;
    if (!permitted(account)) fail('gptSignInRequired');
    if (account.expiresAt > Date.now() + 60_000 || account.earliestRefreshAt > Date.now()) return account;
    if (!refresh) {
      refresh = serial(async () => {
        if (epoch !== version || selected()?.id !== account.id) fail('chatStale');
        let data;
        try { data = await tokenPost({ grant_type: 'refresh_token', client_id: account.clientId, refresh_token: account.refreshToken, resource: RESOURCE }); }
        catch (error) { lastError = error instanceof ChatGPTError ? error.key : 'chatUnavailable'; throw error; }
        const updated = { ...account, ...credentials(data, account) };
        if (data.id_token) await validateIdToken(data.id_token, account.clientId, null, account.subject);
        if (epoch !== version) fail('chatStale');
        await save({ ...state, accounts: state.accounts.map(a => a.id === account.id ? updated : a) });
        return updated;
      }).finally(() => { refresh = null; });
    }
    const updated = await refresh;
    if (signal?.aborted || epoch !== version) fail('chatStale');
    return updated;
  }
  return {
    status,
    async start(origin, accountId) {
      return serial(async () => {
        if (unavailable) fail('gptStorageError');
        if (pending) fail('chatBusy');
        const account = accountId ? state.accounts.find(a => a.id === accountId) : null;
        if (accountId && !account) fail();
        if (!account && state.accounts.length >= 12) fail('gptAccountLimit');
        // Persist the host BEFORE registration; restarts/sign-out never rotate it.
        await save(state);
        const verifier = random();
        const transaction = { state: random(), nonce: random(), verifier, cookie: random(), ticket: random(),
          redirectUri: `${origin}/auth/callback`, expiresAt: Date.now() + 10 * 60_000, launchExpiresAt: Date.now() + 60_000,
          clientId: account?.clientId || 'dynamic_agent_client', accountId: account?.id, epoch, controller: new AbortController() };
        const url = new URL(`${ISSUER}/api/accounts/authorize`);
        const params = { client_id: transaction.clientId, ext_agent_host_id: state.hostId, response_type: 'code', redirect_uri: transaction.redirectUri,
          scope: SCOPES, resource: RESOURCE, state: transaction.state, nonce: transaction.nonce, code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url'),
          ...(!account ? { agent_name_hint: 'TaleAura' } : {}), ...(account?.idToken ? { id_token_hint: account.idToken } : {}), ...(account?.email ? { login_hint: account.email } : {}) };
        Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
        transaction.url = url.href; pending = transaction; lastError = null;
        transaction.timer = setTimeout(() => { if (pending === transaction) { transaction.controller.abort(); pending = null; lastError = 'gptSignInExpired'; } }, 10 * 60_000);
        transaction.timer.unref();
        return { url: `${origin}/auth/launch?ticket=${transaction.ticket}` };
      });
    },
    launch(ticket) {
      if (!pending || pending.launchExpiresAt < Date.now() || !equal(ticket, pending.ticket)) fail('gptSignInExpired');
      pending.ticket = null;
      return { url: pending.url, cookie: pending.cookie };
    },
    async callback(params, cookie) {
      const transaction = pending;
      if (!transaction || transaction.expiresAt < Date.now() || !equal(params.get('state'), transaction.state) || !equal(cookie, transaction.cookie) || transaction.consumed) fail('gptSignInExpired');
      transaction.consumed = true;
      try {
        if (params.has('error')) fail(params.get('error') === 'access_denied' ? 'gptPermissionRequired' : 'gptSignInFailed');
        const supplied = params.get('client_id');
        const clientId = transaction.clientId === 'dynamic_agent_client' ? supplied : transaction.clientId;
        if (!clientId || clientId === 'dynamic_agent_client' || !/^[a-zA-Z0-9_-]{1,200}$/.test(clientId) || (transaction.clientId !== 'dynamic_agent_client' && supplied && supplied !== clientId) || !params.get('code')) fail();
        const data = await tokenPost({ grant_type: 'authorization_code', client_id: clientId, code: params.get('code'), code_verifier: transaction.verifier, redirect_uri: transaction.redirectUri, resource: RESOURCE }, transaction.controller.signal);
        if (pending !== transaction || transaction.controller.signal.aborted) fail('gptSignInExpired');
        const old = state.accounts.find(a => a.id === transaction.accountId);
        const claims = await validateIdToken(data.id_token, clientId, transaction.nonce, old?.subject, transaction.controller.signal);
        const previous = old || state.accounts.find(a => a.clientId === clientId && a.subject === claims.sub);
        const account = { ...previous, id: previous?.id || randomUUID(), clientId, subject: claims.sub, email: typeof claims.email === 'string' ? claims.email.slice(0, 254) : null, ...credentials(data), modelAvailable: false };
        try { account.modelAvailable = await catalog(account, transaction.controller.signal); }
        catch (error) { lastError = error instanceof ChatGPTError ? error.key : 'chatUnavailable'; }
        if (!account.modelAvailable && !lastError) lastError = 'chatModelUnavailable';
        await serial(async () => {
          if (epoch !== transaction.epoch || pending !== transaction || transaction.controller.signal.aborted) fail('gptSignInExpired');
          await save({ ...state, accounts: [...state.accounts.filter(a => a.id !== account.id), account], activeId: account.id, mode: 'chatgpt' });
          epoch++;
        });
        return status();
      } catch (error) { lastError = error instanceof ChatGPTError ? error.key : 'gptSignInFailed'; throw new ChatGPTError(lastError); }
      finally { clearTimeout(transaction.timer); if (pending === transaction) pending = null; }
    },
    async select(mode, id) { return serial(async () => {
      if (pending) fail('chatBusy');
      const account = state.accounts.find(a => a.id === id);
      if (!['configured', 'chatgpt', 'codex'].includes(mode) || (mode === 'chatgpt' && !permitted(account))) fail('gptSignInRequired');
      await save({ ...state, mode, ...(mode === 'chatgpt' ? { activeId: id } : {}) }); epoch++; lastError = null; return status();
    }); },
    async refreshModels() {
      const version = epoch, account = await access();
      const modelAvailable = await catalog(account);
      return serial(async () => {
        if (version !== epoch) fail('chatStale');
        await save({ ...state, accounts: state.accounts.map(a => a.id === account.id ? { ...a, modelAvailable } : a) });
        lastError = modelAvailable ? null : 'chatModelUnavailable'; return status();
      });
    },
    cancel() { if (pending) { clearTimeout(pending.timer); pending.controller.abort(); pending = null; } lastError = null; },
    async welcome() { return serial(async () => { await save({ ...state, welcomed: true }); return status(); }); },
    async logout() {
      this.cancel();
      // Invalidate pending/late work before revoking; never select another provider.
      const account = selected(); epoch++;
      let revoked = !account?.refreshToken;
      if (account?.refreshToken) {
        try {
          const discovery = await get(`${ISSUER}/.well-known/openid-configuration`);
          const url = new URL(discovery.revocation_endpoint);
          if (url.origin !== ISSUER || url.username || url.password) fail();
          const response = await fetcher(url.href, { ...options(AbortSignal.timeout(10_000)), method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ token: account.refreshToken, token_type_hint: 'refresh_token', client_id: account.clientId }).toString() });
          revoked = response.status === 200; await response.body?.cancel().catch(() => {});
        } catch { revoked = false; }
      }
      await serial(async () => { await save({ ...state, accounts: state.accounts.map(a => a.id === account?.id ? { ...a, accessToken: null, refreshToken: null, idToken: null, scopes: [], modelAvailable: false } : a) }); });
      lastError = revoked ? null : 'gptRevocationUnknown';
      return status();
    },
    async complete(messages, format, purpose, signal, hooks = {}) {
      const version = epoch, account = await access(signal);
      if (!account.modelAvailable) fail('chatModelUnavailable');
      if (signal.aborted) fail('chatStale');
      const { name, strict, schema } = format.json_schema;
      const body = { model: CHATGPT_MODEL, input: messages.map(m => ({ role: m.role === 'system' ? 'developer' : m.role, content: m.content })),
        reasoning: { effort: CHATGPT_EFFORT[purpose] || 'medium' }, text: { format: { type: 'json_schema', name, strict, schema } }, store: false, stream: true };
      await hooks.request?.(body);
      if (signal.aborted || version !== epoch) fail('chatStale');
      let response;
      try { response = await fetcher(`${RESOURCE}/responses`, { ...options(signal), method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${account.accessToken}` }, body: JSON.stringify(body) }); }
      catch { fail('chatUnavailable'); }
      await hooks.headers?.(response.status);
      if (!response.ok) return limitedJson(response);
      if (!response.headers.get('content-type')?.includes('text/event-stream')) { await response.body?.cancel().catch(() => {}); fail('chatInvalidAnswer', 'format'); }
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let buffer = '', terminal = null, finished = false, visible = '', totalBytes = 0;
      const processEvent = async event => {
        if (finished) fail('chatInvalidAnswer', 'format');
        if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') { visible += event.delta; if (Buffer.byteLength(visible) > 64_000) fail('chatInvalidAnswer', 'format'); }
        if (event.type === 'response.completed') { if (event.response?.status !== 'completed') fail('chatInvalidAnswer', 'truncated'); terminal = event.response; finished = true; }
        if (event.type === 'response.failed' || event.type === 'response.incomplete' || event.type === 'error') {
          await hooks.usage?.(event.response || null);
          const code = event.response?.error?.code || event.error?.code || event.code;
          fail(['subscription_sharing_usage_limit_exceeded', 'rate_limit_exceeded'].includes(code) ? 'chatRateLimit' : code === 'subscription_sharing_usage_unavailable' ? 'gptPermissionRequired' : event.type === 'response.incomplete' ? 'chatInvalidAnswer' : 'chatUnavailable', event.type === 'response.incomplete' ? 'truncated' : undefined);
        }
      };
      try {
        while (true) {
          if (signal.aborted || version !== epoch) fail('chatStale');
          const { value, done } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength; if (totalBytes > 2_000_000) fail('chatInvalidAnswer', 'format');
          buffer += decoder.decode(value, { stream: true });
          let match;
          while ((match = /\r?\n\r?\n/.exec(buffer))) {
            const block = buffer.slice(0, match.index); buffer = buffer.slice(match.index + match[0].length);
            const data = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
            if (!data || data === '[DONE]') continue;
            let event; try { event = JSON.parse(data); } catch { fail('chatInvalidAnswer', 'format'); }
            await processEvent(event);
          }
          if (buffer.length > 256_000) fail('chatInvalidAnswer', 'format');
        }
      } finally { await reader.cancel().catch(() => {}); }
      if (!finished || !terminal || signal.aborted || version !== epoch) fail('chatInvalidAnswer', 'truncated');
      await hooks.usage?.(terminal);
      const output = terminal.output?.filter(item => item.type === 'message').flatMap(item => item.content || []);
      if (!output?.length || output.some(item => item.type !== 'output_text')) fail('chatInvalidAnswer', 'format');
      const content = output.map(item => item.text).join('');
      if (typeof content !== 'string' || Buffer.byteLength(content) > 64_000 || (visible && visible !== content)) fail('chatInvalidAnswer', 'format');
      await hooks.content?.(content);
      try { return JSON.parse(content); } catch { fail('chatInvalidAnswer', 'format'); }
    },
    close() { this.cancel(); },
  };
}
