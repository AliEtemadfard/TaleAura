import { appendFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const DEBUG_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const UI_DEBUG_EVENTS = new Set(['ui.submitted', 'ui.response_received', 'ui.ready_to_display', 'ui.rejected', 'ui.discarded', 'ui.rendered']);

// Explicitly enabled, local-only content tracing. Never used as a chat cache or
// served back to a browser. The path cannot be selected by an HTTP request.
export async function createDebugLog({ enabled = false, directory, secrets = [] } = {}) {
  const folder = directory || fileURLToPath(new URL('../.local', import.meta.url));
  const path = resolve(folder, 'companion-debug.jsonl');
  const sessionId = randomUUID();
  const hidden = [...new Set(secrets.filter(value => typeof value === 'string' && value.length > 0))];
  let state = enabled ? 'enabled' : 'off', sequence = 0, queue = Promise.resolve();
  const fail = error => {
    if (state !== 'unavailable') console.warn(`[companion] local debug log unavailable (${error?.code || 'write-failed'})`);
    state = 'unavailable';
  };
  function redact(value, key = '') {
    if (/authorization|api[_-]?key|password|secret|cookie|access[_-]?token|^(?:reasoning(?:_content)?|thinking|analysis)$/i.test(key)) return '[REDACTED]';
    if (typeof value === 'string') {
      let text = value;
      for (const secret of hidden) text = text.split(secret).join('[REDACTED]');
      return text.replace(/nvapi-[a-zA-Z0-9_-]+/g, '[REDACTED]')
        .replace(/Bearer\s+[a-zA-Z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
        .replace(/("(?:reasoning_content|reasoning|thinking|analysis)"\s*:\s*)"(?:\\.|[^"\\])*"/gi, '$1"[REDACTED]"')
        .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '[REDACTED REASONING]');
    }
    if (Array.isArray(value)) return value.map(item => redact(item));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, redact(item, name)]));
    return value;
  }
  function write(traceId, event, data) {
    if (state !== 'enabled') return Promise.resolve();
    let record;
    try {
      record = { timestamp: new Date().toISOString(), sessionId, sequence: ++sequence, traceId: DEBUG_ID.test(traceId || '') ? traceId : null, event, data: redact(data) };
      const serialized = JSON.stringify(record);
      if (Buffer.byteLength(serialized) > 512_000) record = { ...record, data: { truncated: true, originalBytes: Buffer.byteLength(serialized), redactedPrefix: serialized.slice(0, 100_000) } };
    } catch (error) { fail(error); return Promise.resolve(); }
    queue = queue.then(() => state === 'enabled' ? appendFile(path, JSON.stringify(record) + '\n', { encoding: 'utf8', mode: 0o600 }) : undefined).catch(fail);
    return queue;
  }
  if (enabled) {
    try { await mkdir(folder, { recursive: true }); }
    catch (error) { fail(error); }
    await write(null, 'debug.started', { format: 'taleaura-debug-1', redactions: ['credentials', 'reasoning fields'], retention: 'append-only; no automatic deletion', note: 'Unvalidated provider output is diagnostic data, not a grounded answer.' });
  }
  return { requested: enabled, status: () => state, write, addSecret: value => { if (value && !hidden.includes(value)) hidden.push(value); }, flush: () => queue };
}
