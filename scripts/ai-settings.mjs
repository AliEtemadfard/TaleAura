import { readFile, writeFile, rename, unlink, lstat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { ChatGPTError } from './chatgpt-provider.mjs';

export const DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
export const validModelId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,159}$/.test(value);
export const freeModel = value => value === 'openrouter/free' || /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._:-]+:free$/.test(value);
const fail = key => { throw new ChatGPTError(key); };
export function validateApi(provider, model, key) {
  if (!['nvidia', 'openrouter'].includes(provider) || !validModelId(model)) fail('aiSettingsInvalid');
  if (provider === 'openrouter' && !freeModel(model)) fail('aiFreeModelRequired');
  if (typeof key !== 'string' || (key && !/^[a-zA-Z0-9._~+/=-]{8,4096}$/.test(key))) fail('aiKeyInvalid');
  if (provider === 'openrouter' && key.startsWith('nvapi-')) fail('aiKeyInvalid');
  if (provider === 'nvidia' && key.startsWith('sk-or-')) fail('aiKeyInvalid');
}

// Only this fixed, ignored server-side .env is writable. Preserve unrelated
// configuration; never return its contents or include credentials in errors.
export function createAISettings(config, path) {
  let profiles = {
    nvidia: { model: DEFAULT_NVIDIA_MODEL, key: '', ...config.apiProfiles?.nvidia },
    openrouter: { model: 'openrouter/free', key: '', ...config.apiProfiles?.openrouter },
  };
  if (profiles[config.provider]) profiles[config.provider] = { model: config.model || profiles[config.provider].model, key: config.key || profiles[config.provider].key };
  return {
    snapshot: () => ({ provider: config.provider, profiles: Object.fromEntries(Object.entries(profiles).map(([name, p]) => [name, { model: p.model, keyConfigured: !!p.key }])) }),
    profile: provider => profiles[provider] && { ...profiles[provider] },
    prepare(input) {
      if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => !['provider', 'model', 'key', 'clearKey', 'codexModel'].includes(k))) fail('aiSettingsInvalid');
      if ('codexModel' in input) {
        if (Object.keys(input).length !== 1 || !validModelId(input.codexModel)) fail('aiSettingsInvalid');
        return { codexModel: input.codexModel, patch: { TALEAURA_CODEX_MODEL: input.codexModel } };
      }
      if (!profiles[input.provider] || (input.clearKey !== undefined && typeof input.clearKey !== 'boolean') || (input.key !== undefined && typeof input.key !== 'string') || (input.clearKey && input.key)) fail('aiSettingsInvalid');
      const previous = profiles[input.provider];
      const key = input.clearKey ? '' : input.key?.trim() || previous.key;
      validateApi(input.provider, input.model, key);
      const prefix = input.provider === 'nvidia' ? 'TALEAURA_NVIDIA' : 'TALEAURA_OPENROUTER';
      return { provider: input.provider, model: input.model, key, patch: { TALEAURA_AI_PROVIDER: input.provider, [`${prefix}_MODEL`]: input.model, [`${prefix}_API_KEY`]: key } };
    },
    async save(prepared) {
      if (!path) fail('aiSettingsStorage');
      const temporary = `${path}.${randomUUID()}.tmp`;
      try {
        let text = '';
        try { const stat = await lstat(path); if (!stat.isFile() || stat.size > 128_000) throw new Error(); text = await readFile(path, 'utf8'); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        const remaining = { ...prepared.patch }, lines = [];
        for (const line of text.split(/\r?\n/)) {
          const name = /^\s*(?:export\s+)?([A-Z_][A-Z_0-9]*)\s*=/.exec(line)?.[1];
          if (name && Object.hasOwn(prepared.patch, name)) {
            if (Object.hasOwn(remaining, name)) { lines.push(`${name}=${remaining[name]}`); delete remaining[name]; }
          } else lines.push(line);
        }
        for (const [name, value] of Object.entries(remaining)) lines.push(`${name}=${value}`);
        const next = lines.join('\n').replace(/\n*$/, '\n');
        if (Buffer.byteLength(next) > 128_000) throw new Error();
        await writeFile(temporary, next, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
        await rename(temporary, path);
      } catch { fail('aiSettingsStorage'); }
      finally { await unlink(temporary).catch(() => {}); }
      if (prepared.provider) {
        profiles = { ...profiles, [prepared.provider]: { model: prepared.model, key: prepared.key } };
        config.provider = prepared.provider;
      }
    },
  };
}

export async function listApiModels(provider, key, fetcher, dispatcher) {
  validateApi(provider, provider === 'nvidia' ? DEFAULT_NVIDIA_MODEL : 'openrouter/free', key);
  if (!key) fail('chatCredentials');
  const url = provider === 'nvidia' ? 'https://integrate.api.nvidia.com/v1/models' : 'https://openrouter.ai/api/v1/models';
  let response;
  try { response = await fetcher(url, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { Accept: 'application/json', Authorization: `Bearer ${key}` }, ...(dispatcher ? { dispatcher } : {}) }); }
  catch { fail('aiModelsUnavailable'); }
  const reader = response.body?.getReader();
  try {
    if (!response.ok) fail(response.status === 401 ? 'chatCredentials' : response.status === 429 ? 'chatRateLimit' : 'aiModelsUnavailable');
    if (!reader || !response.headers.get('content-type')?.includes('application/json')) fail('aiModelsUnavailable');
    const chunks = []; let size = 0;
    while (true) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > 4_000_000) fail('aiModelsUnavailable'); chunks.push(Buffer.from(value)); }
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!Array.isArray(data.data)) fail('aiModelsUnavailable');
    const models = [...new Set(data.data.filter(m => validModelId(m?.id) && (provider !== 'openrouter' || freeModel(m.id) && Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0)).map(m => m.id))].sort().slice(0, 1000);
    if (provider === 'openrouter' && !models.includes('openrouter/free')) models.unshift('openrouter/free');
    return models;
  } catch (error) { if (error instanceof ChatGPTError) throw error; fail('aiModelsUnavailable'); }
  finally { await reader?.cancel().catch(() => {}); }
}
