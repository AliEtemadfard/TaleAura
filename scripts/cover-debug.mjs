import { appendFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const clean = value => {
  if (Array.isArray(value)) return value.map(clean);
  if (!value || typeof value !== 'object') return value;
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (/key|token|secret|authorization|base64|reasoning/i.test(key)) continue;
    result[key] = clean(item);
  }
  return result;
};

// Explicit user request: this ignored local journal includes the generated
// synopsis and exact FLUX prompt, never source excerpts, image bytes, or secrets.
export async function createCoverDebugLog({ directory } = {}) {
  const folder = directory || fileURLToPath(new URL('../.local', import.meta.url));
  const path = resolve(folder, 'cover-debug.jsonl');
  let state = 'enabled', queue = Promise.resolve();
  try { await mkdir(folder, { recursive: true }); }
  catch { state = 'unavailable'; console.warn('[companion] local cover log unavailable'); }
  return {
    status: () => state,
    write(traceId, event, data = {}) {
      const record = JSON.stringify({ timestamp: new Date().toISOString(), eventId: randomUUID(), traceId, event, data: clean(data) }) + '\n';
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
