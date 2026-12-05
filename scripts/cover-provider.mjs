import { loadCover } from './load-companion.mjs';

export const COVER_IMAGE_MODEL = 'black-forest-labs/flux.1-schnell';
export const COVER_IMAGE_URL = 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell';
const CHAT_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
export class CoverError extends Error { constructor(key) { super(key); this.key = key; } }

async function responseJson(response, maxBytes) {
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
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
    const response = await fetcher(url, { method: 'POST', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${key}`, ...(traceId ? { 'X-Taleaura-Cover-Trace': traceId } : {}) }, body: JSON.stringify(body), ...(dispatcher ? { dispatcher } : {}) });
    await debug?.write(traceId, 'provider.response', { stage, provider: 'nvidia', model: stage === 'image' ? COVER_IMAGE_MODEL : CHAT_MODEL, status: response.status, contentType: response.headers.get('content-type'), requestId: response.headers.get('x-request-id') });
    await usage.response(attemptId, 'nvidia', response.status, null);
    const data = await responseJson(response, maxBytes);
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
        await usage.finish(id, { transport: signal.aborted ? 'aborted' : 'failed', validation: error?.key === 'coverInvalid' ? 'rejected_cover' : 'not_validated' }); throw error;
      }
    };
    const brief = await attempt('cover_brief', CHAT_MODEL, async id => {
      const shape = { type: 'string' };
      const body = { model: CHAT_MODEL, messages: service.coverMessages(request), stream: false, max_tokens: 1200, temperature: 0.2, chat_template_kwargs: { enable_thinking: false },
        response_format: { type: 'json_schema', json_schema: { name: 'cover_brief', strict: true, schema: { type: 'object', additionalProperties: false,
          required: ['summary', 'mood', 'concept', 'palette', 'evidence'], properties: { summary: shape, mood: shape, concept: shape, palette: shape,
            evidence: { type: 'array', minItems: 1, maxItems: 4, items: { type: 'object', additionalProperties: false, required: ['sourceId', 'quote'], properties: { sourceId: { type: 'string', enum: request.sources.map(s => s.id) }, quote: shape } } } } } } } };
      await debug?.write(traceId, 'brief.request', { provider: 'nvidia', model: CHAT_MODEL, sourceCount: request.sources.length, coverage: request.coverage });
      const data = await post('https://integrate.api.nvidia.com/v1/chat/completions', config.key, body, signal, id, 64_000, traceId, 'brief');
      if (data.choices?.[0]?.finish_reason === 'length') throw new CoverError('coverInvalid');
      try {
        const validated = service.validateCoverBrief(JSON.parse(data.choices?.[0]?.message?.content), request);
        await debug?.write(traceId, 'brief.validated', { summary: validated.summary, mood: validated.mood, concept: validated.concept, palette: validated.palette, evidenceSourceIds: validated.evidence.map(e => e.sourceId) });
        return validated;
      }
      catch { throw new CoverError('coverInvalid'); }
    });
    const image = await attempt('cover_image', COVER_IMAGE_MODEL, async id => {
      const body = { prompt: service.coverPrompt(brief), mode: 'base', seed: 0, steps: 4, width: 1024, height: 1024, samples: 1, cfg_scale: 0 };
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
