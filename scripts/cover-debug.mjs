import { appendFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const clean = (value, secrets) => {
  if (typeof value === 'string') {
    for (const secret of secrets) value = value.split(secret).join('[REDACTED]');
    return value.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '[REDACTED REASONING]');
  }
  if (Array.isArray(value)) return value.map(item => clean(item, secrets));
  if (!value || typeof value !== 'object') return value;
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (/key|token|secret|authorization|base64|reasoning/i.test(key)) continue;
    result[key] = clean(item, secrets);
  }
  return result;
};

// Explicit user request: this ignored local journal includes full cover inputs,
// generated text, precise validation categories and the exact FLUX prompt.
// It never stores credentials, reasoning fields, proxy secrets or image bytes.
export async function createCoverDebugLog({ directory, secrets = [] } = {}) {
  const hidden = [...new Set(secrets.filter(value => typeof value === 'string' && value.length > 0))];
  const folder = directory || fileURLToPath(new URL('../.local', import.meta.url));
  const path = resolve(folder, 'cover-debug.jsonl');
  let state = 'enabled', queue = Promise.resolve();
  try { await mkdir(folder, { recursive: true }); }
  catch { state = 'unavailable'; console.warn('[companion] local cover log unavailable'); }
  return {
    status: () => state,
    addSecret: value => { if (value && !hidden.includes(value)) hidden.push(value); },
    write(traceId, event, data = {}) {
      const record = JSON.stringify({ timestamp: new Date().toISOString(), eventId: randomUUID(), traceId, event, data: clean(data, hidden) }) + '\n';
      queue = queue.then(async () => {
        if (state !== 'enabled') return;
        try { await appendFile(path, record, { encoding: 'utf8', mode: 0o600 }); }
        catch { state = 'unavailable'; console.warn('[companion] local cover log unavailable'); }
      });
      return queue;
    },
    flush: () => queue,
  };
}
