import { loadCover } from './load-companion.mjs';

export const COVER_IMAGE_MODEL = 'black-forest-labs/flux.1-schnell';
export const COVER_IMAGE_URL = 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell';
const CHAT_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
export class CoverError extends Error { constructor(key, reason) { super(key); this.key = key; this.reason = reason; } }

async function safeValidationDetails(response) {
  if (!response.headers.get('content-type')?.includes('application/json')) { await response.body?.cancel().catch(() => {}); return []; }
  const reader = response.body?.getReader();
  if (!reader) return [];
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 16_384) return [{ field: 'other', type: 'details_too_large' }];
      chunks.push(Buffer.from(value));
    }
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const allowed = new Set(['body', 'prompt', 'image', 'height', 'width', 'cfg_scale', 'mode', 'samples', 'seed', 'steps']);
    if (!Array.isArray(data?.detail)) return [];
    return data.detail.slice(0, 8).map(item => ({
      field: Array.isArray(item?.loc) ? item.loc.slice(0, 6).map(part => typeof part === 'number' ? 'index' : allowed.has(part) ? part : 'other').join('.') : 'other',
      type: typeof item?.type === 'string' && /^[a-z0-9_.-]{1,60}$/i.test(item.type) ? item.type : 'provider_validation',
    }));
  } catch { return [{ field: 'other', type: 'details_unavailable' }]; }
  finally { await reader.cancel().catch(() => {}); }
}

async function responseJson(response, maxBytes, debug, traceId, stage) {
  if (!response.ok) {
    if (response.status === 422) {
      const errors = await safeValidationDetails(response);
      await debug?.write(traceId, 'provider.validation_error', { stage, status: 422, errors });
    } else await response.body?.cancel().catch(() => {});
    throw new CoverError(response.status === 429 ? 'chatRateLimit' : [401, 402].includes(response.status) ? 'chatCredentials' : response.status === 403 ?
      (response.headers.get('content-type')?.includes('text/html') ? 'chatGatewayDenied' : 'chatProviderDenied') : response.status === 404 ? 'chatModelUnavailable' : 'coverUnavailable');
  }
  if (!response.headers.get('content-type')?.includes('application/json') || Number(response.headers.get('content-length')) > maxBytes) { await response.body?.cancel().catch(() => {}); throw new CoverError('coverInvalid'); }
  const reader = response.body.getReader(), chunks = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new CoverError('coverInvalid');
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { await reader.cancel().catch(() => {}); }
}
export function decodeCoverImage(data) {
  const artifact = data?.artifacts?.[0];
  const text = artifact?.base64;
  if (data?.artifacts?.length !== 1 || (artifact.finishReason && artifact.finishReason !== 'SUCCESS') || typeof text !== 'string' || text.length > 12_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text) || text.length % 4) throw new CoverError('coverInvalid');
  const bytes = Buffer.from(text, 'base64');
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217;
  if ((!png && !jpeg) || bytes.length < 24 || bytes.length > 9_000_000) throw new CoverError('coverInvalid');
  return { base64: text, mime: png ? 'image/png' : 'image/jpeg' };
}
export async function createCoverProvider(config, dependencies, usage, dispatcher, debug) {
  const service = await loadCover();
  const configured = config.provider === 'nvidia' && !!config.key?.trim() && !!config.imageKey?.trim();
  const fetcher = dependencies.fetch || fetch;
  async function post(url, key, body, signal, attemptId, maxBytes, traceId, stage) {
    if (signal.aborted) throw new CoverError('coverStopped');
    let response;
    try { response = await fetcher(url, { method: 'POST', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${key}`, ...(traceId ? { 'X-Taleaura-Cover-Trace': traceId } : {}) }, body: JSON.stringify(body), ...(dispatcher ? { dispatcher } : {}) }); }
    catch {
      await debug?.write(traceId, 'provider.failed', { stage, category: signal.aborted ? 'aborted' : 'network' });
      throw new CoverError(signal.aborted ? 'coverStopped' : 'coverUnavailable');
    }
    await debug?.write(traceId, 'provider.response', { stage, provider: 'nvidia', model: stage === 'image' ? COVER_IMAGE_MODEL : CHAT_MODEL, status: response.status, contentType: response.headers.get('content-type'), requestId: response.headers.get('x-request-id') });
    await usage.response(attemptId, 'nvidia', response.status, null);
    const data = await responseJson(response, maxBytes, debug, traceId, stage);
    await usage.response(attemptId, 'nvidia', response.status, data);
    return data;
  }
  return { configured, async run(input, signal, traceId) {
    let request;
    try { request = service.validateCoverRequest(input); } catch { throw new CoverError('coverInvalid'); }
    if (!configured) throw new CoverError('coverSetup');
    const attempt = async (purpose, model, work) => {
      if (signal.aborted) throw new CoverError('coverStopped');
      const id = await usage.start({ traceId, attempt: purpose === 'cover_brief' ? 1 : 2, purpose, provider: 'nvidia', model });
      try {
        const result = await work(id);
        if (signal.aborted) throw new CoverError('coverStopped');
        await usage.finish(id, { validation: 'accepted', ...(purpose === 'cover_image' ? { imagesGenerated: 1 } : {}) });
        return result;
      } catch (error) {
        await usage.finish(id, { transport: signal.aborted ? 'aborted' : 'failed', validation: error?.reason || (error?.key === 'coverInvalid' ? 'rejected_cover' : 'not_validated') }); throw error;
      }
    };
    const brief = await attempt('cover_brief', CHAT_MODEL, async id => {
      const shape = { type: 'string' };
      const fields = ['detailedSynopsis', 'settingPeriod', 'setting', 'characters', 'atmosphere', 'visualMotifs', 'concept', 'palette'];
      const body = { model: CHAT_MODEL, messages: service.coverMessages(request), stream: false, max_tokens: 3000, temperature: 0.35, chat_template_kwargs: { enable_thinking: false },
        response_format: { type: 'json_schema', json_schema: { name: 'cover_brief', strict: true, schema: { type: 'object', additionalProperties: false,
          required: fields, properties: Object.fromEntries(fields.map(field => [field, shape])) } } } };
      await debug?.write(traceId, 'brief.request', { provider: 'nvidia', model: CHAT_MODEL, messages: body.messages, sourceCount: request.sources.length, coverage: request.coverage,
        parameters: { stream: body.stream, maxOutputTokens: body.max_tokens, temperature: body.temperature, chatTemplate: body.chat_template_kwargs, responseFormat: body.response_format } });
      const data = await post('https://integrate.api.nvidia.com/v1/chat/completions', config.key, body, signal, id, 64_000, traceId, 'brief');
      const finishReason = data.choices?.[0]?.finish_reason;
      const content = data.choices?.[0]?.message?.content;
      await debug?.write(traceId, 'brief.response_text', { finishReason: finishReason || null, content: typeof content === 'string' ? content : null, contentType: typeof content });
      if (finishReason === 'length') { await debug?.write(traceId, 'brief.rejected', { reason: 'brief_truncated' }); throw new CoverError('coverInvalid', 'brief_truncated'); }
      try {
        let parsed;
        try { parsed = JSON.parse(content); }
        catch { throw new CoverError('coverInvalid', typeof content === 'string' ? 'brief_json_invalid' : 'brief_content_missing'); }
        const validated = service.validateCoverBrief(parsed, request);
        await debug?.write(traceId, 'brief.validated', validated);
        return validated;
      }
      catch (error) {
        const reason = error?.reason || (error?.name === 'CoverBriefValidationError' ? error.message : 'brief_shape');
        await debug?.write(traceId, 'brief.rejected', { reason });
        throw error instanceof CoverError ? error : new CoverError('coverInvalid', reason);
      }
    });
    const image = await attempt('cover_image', COVER_IMAGE_MODEL, async id => {
      const body = { prompt: service.coverPrompt(brief), mode: 'base', image: null, seed: 0, steps: 4, width: 1024, height: 1024, samples: 1, cfg_scale: 0 };
      await debug?.write(traceId, 'image.request', { provider: 'nvidia', model: COVER_IMAGE_MODEL, ...body });
      const data = await post(COVER_IMAGE_URL, config.imageKey, body, signal, id, 12_500_000, traceId, 'image');
      const decoded = decodeCoverImage(data);
      await debug?.write(traceId, 'image.validated', { model: COVER_IMAGE_MODEL, mime: decoded.mime, encodedBytes: decoded.base64.length, width: 1024, height: 1024 });
      return decoded;
    });
    // Neither raw upstream payloads nor private reasoning are ever forwarded.
    await debug?.write(traceId, 'job.completed', { status: 'ready', coverage: request.coverage, model: COVER_IMAGE_MODEL });
    return { identity: request.identity, brief, image, coverage: request.coverage, model: COVER_IMAGE_MODEL };
  } };
}
