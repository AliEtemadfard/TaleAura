import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// Published rates checked 2026-12-06. These are estimates, never a bill or an
// account-wide balance. Text-to-image has four output tiles and no input image.
export const IMAGE_RATE = { model: '@cf/black-forest-labs/flux-2-klein-4b', neurons: 104.2, listPriceUsd: 0.001148,
  dailyFreeNeurons: 10000, checkedOn: '2026-12-06', source: 'https://developers.cloudflare.com/workers-ai/platform/pricing/' };

export async function createImageUsageLog({ directory, provider, accountId = '' } = {}) {
  const folder = directory || fileURLToPath(new URL('../.local', import.meta.url));
  const path = resolve(folder, 'image-usage.json');
  const selectedProvider = () => typeof provider === 'function' ? provider() : provider;
  const scopeOf = () => createHash('sha256').update(`${selectedProvider()}:${accountId}`).digest('hex').slice(0, 16);
  let ledger = { version: 1, calls: [] }, queue = Promise.resolve(), state = 'enabled';
  const summary = () => {
    const provider = selectedProvider(), scope = scopeOf();
    const day = new Date().toISOString().slice(0, 10);
    const today = ledger.calls.filter(c => (c.scope === scope || (c.scope === null && c.provider === provider)) && c.dispatchedAt?.startsWith(day) && c.outcome !== 'cancelled_before_dispatch');
    const cloud = today.filter(c => c.provider === 'cloudflare' && c.model === IMAGE_RATE.model);
    const reserved = Number((cloud.length * IMAGE_RATE.neurons).toFixed(2));
    return { status: state, utcDay: day, provider, attemptsToday: today.length,
      generatedToday: today.filter(c => c.generated === true).length,
      uncertainAttemptsToday: today.filter(c => c.generated !== true).length,
      historicalUnscopedAttemptsToday: today.filter(c => c.scope === null).length,
      actualCostUsd: null, actualAccountRemaining: null,
      quota: provider === 'cloudflare' ? { dailyFreeNeurons: IMAGE_RATE.dailyFreeNeurons,
        localReservedNeuronsEstimate: reserved,
        localRemainingImagesEstimate: Math.max(0, Math.floor((IMAGE_RATE.dailyFreeNeurons - reserved) / IMAGE_RATE.neurons)),
        accountWide: false, failuresReserved: true, reset: '00:00 UTC (provider documentation)', rate: IMAGE_RATE } : null };
  };
  async function save() {
    await writeFile(path + '.tmp', JSON.stringify({ ...ledger, updatedAt: new Date().toISOString(), summary: summary() }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    await rename(path + '.tmp', path);
  }
  const fail = () => { state = 'unavailable'; console.warn('[companion] local image usage unavailable; quota estimate incomplete'); };
  try {
    await mkdir(folder, { recursive: true });
    try { const saved = JSON.parse(await readFile(path, 'utf8')); if (saved.version !== 1 || !Array.isArray(saved.calls)) throw new Error(); ledger = saved; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    // Import only whitelisted legacy metadata, once. Older records have no
    // account identity, so reserve them conservatively without assigning one.
    try {
      const previous = JSON.parse(await readFile(resolve(folder, 'companion-usage.json'), 'utf8'));
      for (const c of previous.calls ?? []) {
        if (!['cover_image', 'scene_image'].includes(c.purpose) || !['cloudflare', 'nvidia'].includes(c.provider) ||
          ![IMAGE_RATE.model, 'black-forest-labs/flux.1-schnell'].includes(c.model) || typeof c.id !== 'string' || !/^[a-zA-Z0-9:-]{1,160}$/.test(c.id) ||
          typeof c.timestamp !== 'string' || !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(c.timestamp) || ledger.calls.some(x => x.usageId === c.id)) continue;
        ledger.calls.push({ id: randomUUID(), usageId: c.id, scope: null, purpose: c.purpose, provider: c.provider, model: c.model,
          dispatchedAt: c.timestamp, provenance: 'legacy_account_unknown', width: 1024, height: 1024,
          httpStatus: Number.isInteger(c.httpStatus) && c.httpStatus >= 100 && c.httpStatus <= 599 ? c.httpStatus : null,
          outcome: c.imagesGenerated === 1 ? 'provider_image_received' : 'legacy_outcome_unknown', generated: c.imagesGenerated === 1 ? true : null,
          actualCostUsd: null, estimatedNeurons: c.provider === 'cloudflare' ? IMAGE_RATE.neurons : null,
          estimatedListPriceUsd: c.provider === 'cloudflare' ? IMAGE_RATE.listPriceUsd : null, rateCheckedOn: IMAGE_RATE.checkedOn });
      }
    } catch { /* Missing/unreadable legacy metadata cannot establish past usage. */ }
    await save();
  } catch { fail(); }
  const mutate = work => { queue = queue.then(async () => { if (state === 'enabled') { work(); await save(); } }).catch(fail); return queue; };
  return {
    summary,
    async start({ traceId, purpose, model, usageId }) {
      const id = randomUUID();
      const provider = selectedProvider(), scope = scopeOf();
      await mutate(() => ledger.calls.push({ id, traceId, usageId, scope, purpose, provider, model, dispatchedAt: new Date().toISOString(),
        requestedWidth: 1024, requestedHeight: 1024, width: provider === 'codex' ? null : 1024, height: provider === 'codex' ? null : 1024, httpStatus: null, outcome: 'pending', generated: null, actualCostUsd: null,
        estimatedNeurons: provider === 'cloudflare' ? IMAGE_RATE.neurons : null,
        estimatedListPriceUsd: provider === 'cloudflare' ? IMAGE_RATE.listPriceUsd : null, rateCheckedOn: IMAGE_RATE.checkedOn }));
      return id;
    },
    response(id, status) { return mutate(() => { const c = ledger.calls.find(c => c.id === id); if (c && Number.isInteger(status)) c.httpStatus = status; }); },
    finish(id, outcome, generated = null, dimensions) { return mutate(() => { const c = ledger.calls.find(c => c.id === id); if (c) {
      Object.assign(c, { outcome, generated, finishedAt: new Date().toISOString() });
      if (dimensions && Number.isSafeInteger(dimensions.width) && Number.isSafeInteger(dimensions.height)) Object.assign(c, { width: dimensions.width, height: dimensions.height });
    } }); },
    client(traceId, event) { return mutate(() => {
      const call = [...ledger.calls].reverse().find(c => c.traceId === traceId);
      if (!call) return;
      call.clientEvents ??= [];
      if (call.clientEvents.length < 8 && !call.clientEvents.some(e => e.event === event)) call.clientEvents.push({ event, timestamp: new Date().toISOString() });
    }); },
    flush: () => queue,
  };
}
