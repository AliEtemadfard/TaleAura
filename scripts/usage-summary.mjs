// Public summaries contain counters only, never raw ledger rows or account text.
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const amount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
const providers = new Set(['nvidia', 'openrouter', 'ollama', 'chatgpt', 'codex']);
export const LUNA_API_SCENARIO = Object.freeze({ model: 'gpt-6-luna', inputUsdPerMillion: 0.1, outputUsdPerMillion: 0.5,
  checkedOn: '2026-12-10', source: 'https://developers.openai.com/api/docs/models/gpt-6-luna' });
const lunaRates = [LUNA_API_SCENARIO, Object.freeze({ model: 'gpt-5.6-luna', inputUsdPerMillion: 0.2, outputUsdPerMillion: 1.2,
  checkedOn: '2026-12-10', source: 'https://developers.openai.com/api/docs/models/gpt-5.6-luna' })];
function totals(calls) {
  const result = { attempts: calls.length, inputTokens: 0, outputTokens: 0, totalTokens: 0, missingTokenCalls: 0,
    reportedCostUsd: null, knownCostCalls: 0, unknownCostCalls: 0, imagesReceived: 0 };
  let cost = 0;
  for (const call of calls) {
    const input = count(call.usage?.inputTokens), output = count(call.usage?.outputTokens);
    result.inputTokens += input ?? 0; result.outputTokens += output ?? 0;
    result.totalTokens += count(call.usage?.totalTokens) ?? (input !== null && output !== null ? input + output : 0);
    if (input === null || output === null) result.missingTokenCalls++;
    const usd = amount(call.cost?.usd);
    if (usd === null) result.unknownCostCalls++; else { result.knownCostCalls++; cost += usd; }
    if (call.imagesGenerated === 1 && ['cover_image', 'scene_image'].includes(call.purpose)) result.imagesReceived++;
  }
  if (result.knownCostCalls) result.reportedCostUsd = Number(cost.toFixed(12));
  return result;
}
function scenario(calls) {
  let usd = 0, eligibleCalls = 0, missingTokenCalls = 0;
  const rates = [];
  for (const call of calls) {
    const rate = lunaRates.find(rate => rate.model === call.model);
    if (!rate || ['cover_image', 'scene_image'].includes(call.purpose)) continue;
    if (!rates.includes(rate)) rates.push(rate);
    const input = count(call.usage?.inputTokens), output = count(call.usage?.outputTokens);
    if (input === null || output === null) { missingTokenCalls++; continue; }
    eligibleCalls++;
    // Hypothetical Standard API text price, treating every input as uncached.
    // This is neither a Codex charge nor an estimate of included-plan usage.
    const long = input > 272_000;
    usd += (input * rate.inputUsdPerMillion * (long ? 2 : 1) + output * rate.outputUsdPerMillion * (long ? 1.5 : 1)) / 1_000_000;
  }
  return { rates, usd: eligibleCalls ? Number(usd.toFixed(12)) : null, eligibleCalls, missingTokenCalls };
}
export function summarizeUsage(calls, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const summarize = records => ({ ...totals(records), providers: [...new Set(records.map(c => providers.has(c.provider) ? c.provider : 'other'))].sort().map(provider => ({ provider, ...totals(records.filter(c => (providers.has(c.provider) ? c.provider : 'other') === provider)) })), apiScenario: scenario(records) });
  return { utcDay: day, all: summarize(calls), today: summarize(calls.filter(c => typeof c.timestamp === 'string' && c.timestamp.startsWith(day + 'T'))) };
}
export function sanitizeCodexLimits(data) {
  const window = value => {
    if (!value || amount(value.usedPercent) === null) return null;
    const seconds = count(value.resetsAt);
    return { usedPercent: value.usedPercent, windowDurationMins: count(value.windowDurationMins),
      resetsAt: seconds !== null && Number.isFinite(new Date(seconds * 1000).getTime()) ? seconds : null };
  };
  const entries = data?.rateLimitsByLimitId && typeof data.rateLimitsByLimitId === 'object' && !Array.isArray(data.rateLimitsByLimitId)
    ? Object.entries(data.rateLimitsByLimitId) : [['codex', data?.rateLimits]];
  return entries.slice(0, 8).map(([id, value], i) => ({ id: /^[a-zA-Z0-9_.-]{1,80}$/.test(id) ? id : `pool-${i + 1}`,
    primary: window(value?.primary), secondary: window(value?.secondary) })).filter(x => x.primary || x.secondary);
}
export function sanitizeCodexActivity(data) { return { lifetimeTokens: count(data?.summary?.lifetimeTokens) }; }
