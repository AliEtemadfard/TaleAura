import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { summarizeUsage } from './usage-summary.mjs';

const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const amount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

// Metadata only, independent of content debug logging. No prompt, response text,
// book identifiers, credentials or arbitrary provider fields enter this file.
export async function createUsageLog({ directory } = {}) {
  const folder = directory || fileURLToPath(new URL('../.local', import.meta.url));
  const path = resolve(folder, 'companion-usage.json');
  let state = 'enabled', queue = Promise.resolve();
  let ledger = { version: 1, currency: 'USD', updatedAt: null, totals: {}, calls: [] };
  const fail = () => {
    if (state !== 'unavailable') console.warn('[companion] local usage file unavailable; usage may be incomplete');
    state = 'unavailable';
  };
  async function save() {
    ledger.updatedAt = new Date().toISOString();
    const calls = ledger.calls;
    ledger.totals = {
      attempts: calls.length,
      inputTokensReported: calls.reduce((sum, c) => sum + (c.usage.inputTokens ?? 0), 0),
      outputTokensReported: calls.reduce((sum, c) => sum + (c.usage.outputTokens ?? 0), 0),
      totalTokensReported: calls.reduce((sum, c) => sum + (c.usage.totalTokens ?? 0), 0),
      reportedCostUsd: Number(calls.reduce((sum, c) => sum + (c.cost.usd ?? 0), 0).toFixed(12)),
      unknownCostAttempts: calls.filter(c => c.cost.usd === null).length,
      missingUsageAttempts: calls.filter(c => c.usage.inputTokens === null || c.usage.outputTokens === null).length,
      imagesRequested: calls.filter(c => ['cover_image', 'scene_image'].includes(c.purpose)).length,
      imagesGeneratedReported: calls.reduce((sum, c) => sum + (c.imagesGenerated ?? 0), 0),
    };
    // Keep the last complete JSON readable even if writing is interrupted.
    const temporary = path + '.tmp';
    await writeFile(temporary, JSON.stringify(ledger, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    await rename(temporary, path);
  }
  function mutate(work) {
    queue = queue.then(async () => { if (state === 'enabled') { work(); await save(); } }).catch(fail);
    return queue;
  }
  try {
    await mkdir(folder, { recursive: true });
    try {
      const saved = JSON.parse(await readFile(path, 'utf8'));
      if (saved.version !== 1 || saved.currency !== 'USD' || !Array.isArray(saved.calls) || saved.calls.some(c =>
        !c || typeof c.id !== 'string' || !c.usage || !c.cost ||
        ![c.usage.inputTokens, c.usage.outputTokens, c.usage.totalTokens].every(v => v === null || count(v) !== null) ||
        !(c.cost.usd === null || amount(c.cost.usd) !== null))) throw new Error('invalid-ledger');
      ledger = saved;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await save();
  } catch { fail(); }
  return {
    status: () => state,
    summary: () => ({ status: state, updatedAt: ledger.updatedAt, ...summarizeUsage(ledger.calls) }),
    async start({ traceId, attempt, provider, model, purpose }) {
      const id = randomUUID();
      await mutate(() => ledger.calls.push({ id, timestamp: new Date().toISOString(), traceId, attempt,
        purpose: purpose || (attempt === 1 ? 'answer' : 'overlap_repair'), provider, model,
        transport: 'pending', httpStatus: null, validation: 'pending',
        usage: { inputTokens: null, outputTokens: null, totalTokens: null },
        cost: { usd: null, status: 'not_reported' },
      }));
      return id;
    },
    response(id, provider, status, data) {
      return mutate(() => {
        const call = ledger.calls.find(c => c.id === id); if (!call) return;
        call.httpStatus = status; call.transport = 'response';
        const inputTokens = count(provider === 'ollama' ? data?.prompt_eval_count : ['chatgpt', 'codex'].includes(provider) ? data?.usage?.input_tokens : data?.usage?.prompt_tokens);
        const outputTokens = count(provider === 'ollama' ? data?.eval_count : ['chatgpt', 'codex'].includes(provider) ? data?.usage?.output_tokens : data?.usage?.completion_tokens);
        call.usage = { inputTokens, outputTokens, totalTokens: count(data?.usage?.total_tokens) ??
          (inputTokens !== null && outputTokens !== null ? count(inputTokens + outputTokens) : null) };
        // Only OpenRouter documents usage.cost as a USD credit charge. NVIDIA
        // token counts do not establish a price; never infer a zero charge.
        const usd = provider === 'openrouter' ? amount(data?.usage?.cost) : null;
        call.cost = { usd, status: usd === null ? 'not_reported' : 'provider_reported' };
      });
    },
    sceneValidation(id, report) {
      const allowed = new Set(['compact_text', 'optional_entities', 'entity_shape', 'existing_entity_preserved', 'entity_evidence_omitted', 'duplicate_entity',
        'entity_id_mapped', 'entity_quote_restored', 'entity_references', 'source_references', 'current_source_attached', 'scene_quote_omitted', 'scene_quote_restored', 'reuse_target_repaired', 'artistic_first_image']);
      return mutate(() => {
        const call = ledger.calls.find(c => c.id === id); if (!call) return;
        call.sceneValidation = {
          category: ['accepted', 'repaired', 'rejected'].includes(report?.category) ? report.category : 'rejected',
          reason: ['plan_shape', 'decision', 'brief_json_invalid', 'brief_content_missing', 'brief_truncated'].includes(report?.reason) ? report.reason : null,
          repairs: Array.isArray(report?.repairs) ? [...new Set(report.repairs.filter(x => allowed.has(x)))].slice(0, 20) : [],
          discardedEntities: count(report?.discardedEntities) ?? 0,
          decision: ['generate', 'reuse'].includes(report?.decision) ? report.decision : null,
        };
      });
    },
    finish(id, { transport, validation, imagesGenerated } = {}) {
      return mutate(() => {
        const call = ledger.calls.find(c => c.id === id); if (!call) return;
        if (transport && call.transport === 'pending') call.transport = transport;
        if (validation) call.validation = validation;
        if (imagesGenerated === 1 && ['cover_image', 'scene_image'].includes(call.purpose)) call.imagesGenerated = 1;
      });
    },
    flush: () => queue,
  };
}
