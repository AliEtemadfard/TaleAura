import { loadCover, loadScene } from './load-companion.mjs';
import { createImageUsageLog } from './image-usage.mjs';
import { CHATGPT_MODEL, CHATGPT_EFFORT, ChatGPTError } from './chatgpt-provider.mjs';
import { CODEX_IMAGE_MODEL } from './codex-provider.mjs';

export const COVER_IMAGE_MODEL = 'black-forest-labs/flux.1-schnell';
export const COVER_IMAGE_URL = 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell';
export const CLOUDFLARE_IMAGE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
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
export function decodeCloudflareImage(data) {
  if (data?.success !== true || (Array.isArray(data.errors) && data.errors.length)) throw new CoverError('coverUnavailable', 'image_provider_error');
  return decodeCoverImage({ artifacts: [{ base64: data.result?.image }] });
}
export async function createCoverProvider(config, dependencies, usage, dispatcher, debug) {
  const service = await loadCover();
  const scenes = await loadScene();
  // Preserve older NVIDIA-only configurations; new installations explicitly select Cloudflare.
  const imageProvider = config.imageProvider || 'nvidia';
  if (!['nvidia', 'cloudflare'].includes(imageProvider)) throw new Error('Choose cloudflare or nvidia for TALEAURA_IMAGE_PROVIDER');
  const cloudflare = imageProvider === 'cloudflare';
  const accountId = config.cloudflareAccountId?.trim() || '';
  if (cloudflare && accountId && !/^[a-f0-9]{32}$/i.test(accountId)) throw new Error('Use a 32-character Cloudflare Account ID');
  const imageKey = cloudflare ? config.cloudflareKey?.trim() : config.imageKey?.trim();
  const nativeImageModel = cloudflare ? CLOUDFLARE_IMAGE_MODEL : COVER_IMAGE_MODEL;
  const useCLI = () => config.chatgpt?.status().mode === 'codex';
  const imageUsage = dependencies.imageUsage || await createImageUsageLog({ directory: dependencies.usageDirectory, provider: () => useCLI() ? 'codex' : imageProvider, accountId });
  const imageUrl = cloudflare ? `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${nativeImageModel}` : COVER_IMAGE_URL;
  const apiModel = config.model || (config.provider === 'openrouter' ? 'openrouter/free' : CHAT_MODEL);
  const isConfigured = () => useCLI() ? config.codex.status().configured && config.codex.status().imageAvailable : (config.chatgpt?.status().mode === 'chatgpt' ? config.chatgpt.status().configured : ['nvidia', 'openrouter'].includes(config.provider) && !!config.key?.trim()) && !!imageKey && (!cloudflare || !!accountId);
  const fetcher = dependencies.fetch || fetch;
  async function post(url, key, body, signal, attemptId, maxBytes, traceId, stage, onResponse) {
    if (signal.aborted) throw new CoverError('coverStopped');
    let response;
    const multipart = body instanceof FormData;
    const provider = stage === 'image' ? imageProvider : config.provider;
    try { response = await fetcher(url, { method: 'POST', redirect: 'error', signal,
      headers: { ...(!multipart ? { 'Content-Type': 'application/json' } : {}), Accept: 'application/json', Authorization: `Bearer ${key}`, ...(traceId ? { 'X-Taleaura-Cover-Trace': traceId } : {}) }, body: multipart ? body : JSON.stringify(body), ...(dispatcher ? { dispatcher } : {}) }); }
    catch {
      await debug?.write(traceId, 'provider.failed', { stage, category: signal.aborted ? 'aborted' : 'network' });
      throw new CoverError(signal.aborted ? 'coverStopped' : 'coverUnavailable');
    }
    await debug?.write(traceId, 'provider.response', { stage, provider, model: stage === 'image' ? nativeImageModel : apiModel, status: response.status, contentType: response.headers.get('content-type'), requestId: response.headers.get('x-request-id') });
    await onResponse?.(response.status);
    await usage.response(attemptId, provider, response.status, null);
    let data;
    try { data = await responseJson(response, maxBytes, debug, traceId, stage); }
    catch (error) { error.httpStatus = response.status; throw error; }
    await usage.response(attemptId, provider, response.status, data);
    return data;
  }
  return { get configured() { return isConfigured(); }, get imageModel() { return useCLI() ? CODEX_IMAGE_MODEL : nativeImageModel; }, imageUsage, async run(input, signal, traceId) {
    const useCodex = useCLI();
    const useChatGPT = config.chatgpt?.status().mode === 'chatgpt';
    const textProvider = useCodex ? 'codex' : useChatGPT ? 'chatgpt' : config.provider;
    const textModel = useCodex ? config.codex.status().model : useChatGPT ? CHATGPT_MODEL : apiModel;
    const selectedImageProvider = useCodex ? 'codex' : imageProvider;
    const imageModel = useCodex ? CODEX_IMAGE_MODEL : nativeImageModel;
    const scene = input?.purpose === 'reading_scene';
    const journal = scene ? undefined : debug;
    let request;
    try { request = scene ? scenes.validateSceneRequest(input) : service.validateCoverRequest(input); } catch { throw new CoverError(scene ? 'sceneInvalid' : 'coverInvalid'); }
    if (!isConfigured()) throw new CoverError('coverSetup');
    const attempt = async (purpose, model, work) => {
      if (signal.aborted) throw new CoverError('coverStopped');
      const isImage = purpose.endsWith('_image');
      const id = await usage.start({ traceId, attempt: isImage ? 2 : 1, purpose, provider: isImage ? selectedImageProvider : textProvider, model });
      try {
        const result = await work(id);
        if (signal.aborted) throw new CoverError('coverStopped');
        await usage.finish(id, { validation: 'accepted', ...(isImage ? { imagesGenerated: 1 } : {}) });
        return result;
      } catch (error) {
        await usage.finish(id, { transport: signal.aborted ? 'aborted' : 'failed', validation: error?.reason || (error?.key === 'coverInvalid' ? 'rejected_cover' : 'not_validated') }); throw error;
      }
    };
    const brief = await attempt(scene ? 'scene_plan' : 'cover_brief', textModel, async id => {
      const shape = { type: 'string' };
      const fields = Object.keys(service.COVER_BRIEF_LIMITS);
      const body = { model: textModel, messages: scene ? scenes.sceneMessages(request) : service.coverMessages(request), stream: false, max_tokens: scene ? 2400 : 3000, temperature: 0.2, ...(config.provider === 'openrouter' ? { provider: { require_parameters: true, data_collection: 'deny', max_price: { prompt: 0, completion: 0 } } } : { chat_template_kwargs: { enable_thinking: false } }),
        response_format: scene ? scenes.sceneResponseFormat(request) : { type: 'json_schema', json_schema: { name: 'cover_brief', strict: true, schema: { type: 'object', additionalProperties: false,
          required: fields, properties: Object.fromEntries(fields.map(field => [field, shape])) } } } };
      await journal?.write(traceId, 'brief.request', { provider: textProvider, model: textModel, messages: body.messages, sourceCount: request.sources.length, coverage: request.coverage,
        parameters: useCodex || useChatGPT ? { transport: useCodex ? 'codex-cli-stdio' : 'https-responses', stream: true, store: false, reasoning: CHATGPT_EFFORT[scene ? 'scene_plan' : 'cover_brief'], responseFormat: body.response_format } : { stream: body.stream, maxOutputTokens: body.max_tokens, temperature: body.temperature, chatTemplate: body.chat_template_kwargs, responseFormat: body.response_format } });
      let finishReason, content, parsedGPT;
      if (useChatGPT || useCodex) {
        try {
          parsedGPT = await (useCodex ? config.codex : config.chatgpt).complete(body.messages, body.response_format, scene ? 'scene_plan' : 'cover_brief', signal, {
            request: requestBody => journal?.write(traceId, 'brief.request_parameters', { body: requestBody }),
            headers: status => usage.response(id, textProvider, status, null),
            usage: data => usage.response(id, textProvider, useCodex ? null : 200, data),
            content: text => { content = text; },
          });
          finishReason = 'stop';
        } catch (error) {
          if (error instanceof ChatGPTError) {
            const reason = error.reason === 'truncated' ? 'brief_truncated' : error.key === 'chatInvalidAnswer' ? 'brief_json_invalid' : undefined;
            if (scene && reason) await usage.sceneValidation(id, { category: 'rejected', reason });
            await journal?.write(traceId, 'brief.rejected', { reason: reason || error.key });
            throw new CoverError(error.key === 'chatInvalidAnswer' ? 'coverInvalid' : error.key, reason);
          }
          throw error;
        }
      } else {
        const data = await post(config.provider === 'openrouter' ? 'https://openrouter.ai/api/v1/chat/completions' : 'https://integrate.api.nvidia.com/v1/chat/completions', config.key, body, signal, id, 64_000, traceId, 'brief');
        finishReason = data.choices?.[0]?.finish_reason;
        content = data.choices?.[0]?.message?.content;
      }
      await journal?.write(traceId, 'brief.response_text', { finishReason: finishReason || null, content: typeof content === 'string' ? content : null, contentType: typeof content });
      if (finishReason === 'length') {
        if (scene) await usage.sceneValidation(id, { category: 'rejected', reason: 'brief_truncated' });
        await journal?.write(traceId, 'brief.rejected', { reason: 'brief_truncated' }); throw new CoverError('coverInvalid', 'brief_truncated');
      }
      try {
        let parsed;
        try { parsed = useChatGPT || useCodex ? parsedGPT : JSON.parse(content); }
        catch { throw new CoverError('coverInvalid', typeof content === 'string' ? 'brief_json_invalid' : 'brief_content_missing'); }
        let validated;
        if (scene) {
          const inspected = scenes.inspectScenePlan(parsed, request); validated = inspected.plan;
          await usage.sceneValidation(id, inspected.diagnostics);
        } else validated = service.validateCoverBrief(parsed, request);
        await journal?.write(traceId, 'brief.validated', validated);
        return validated;
      }
      catch (error) {
        const reason = error?.reason || (scene ? 'scene_plan_shape_or_sources' : error?.name === 'CoverBriefValidationError' ? error.message : 'brief_shape');
        if (scene) await usage.sceneValidation(id, { category: 'rejected', reason });
        await journal?.write(traceId, 'brief.rejected', { reason });
        throw error instanceof CoverError ? error : new CoverError('coverInvalid', reason);
      }
    });
    const sceneResult = scene ? { identity: request.identity, pageIndex: request.pageIndex, jobId: request.jobId, libraryRevision: request.libraryRevision, plan: brief } : null;
    if (scene && brief.decision !== 'generate') return sceneResult;
    const prompt = scene ? scenes.scenePrompt(brief, request) : service.coverPrompt(brief);
    const image = await attempt(scene ? 'scene_image' : 'cover_image', imageModel, async id => {
      // FormData normalizes text line endings. Canonicalize first so the private
      // prompt journal records the exact text the remote multipart parser sees.
      const parameters = useCodex ? { prompt, width: 1024, height: 1024 } : cloudflare ? { prompt: prompt.replace(/\r?\n/g, '\r\n'), width: 1024, height: 1024 }
        : { prompt, mode: 'base', image: null, steps: 4, width: 1024, height: 1024, samples: 1, cfg_scale: 0 };
      let body = parameters;
      if (cloudflare && !useCodex) {
        body = new FormData();
        for (const [name, value] of Object.entries(parameters)) body.set(name, String(value));
      }
      await journal?.write(traceId, 'image.request', { provider: selectedImageProvider, model: imageModel, encoding: useCodex ? 'codex-cli-stdio' : cloudflare ? 'multipart/form-data' : 'application/json', ...parameters });
      if (signal.aborted) throw new CoverError('coverStopped');
      const imageId = await imageUsage.start({ traceId, purpose: scene ? 'scene_image' : 'cover_image', model: imageModel, usageId: id });
      let decoded, dimensions, dispatched = false;
      try {
        if (signal.aborted) throw new CoverError('coverStopped');
        // Record HTTP status even when decoding fails; unknown charges are never zero.
        const trackedFetch = async () => {
          dispatched = true;
          return post(imageUrl, imageKey, body, signal, id, 12_500_000, traceId, 'image', status => imageUsage.response(imageId, status));
        };
        if (useCodex) {
          dispatched = true;
          let base64;
          try { base64 = await config.codex.image(prompt, signal, { usage: data => usage.response(id, 'codex', null, data) }); }
          catch (error) { throw error instanceof ChatGPTError ? new CoverError(error.key, error.reason) : error; }
          decoded = decodeCoverImage({ artifacts: [{ base64 }] });
          const bytes = Buffer.from(base64, 'base64');
          dimensions = decoded.mime === 'image/png' && bytes.subarray(12, 16).toString('ascii') === 'IHDR'
            ? { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) } : null;
          if (!dimensions || !service.validIllustrationSize(dimensions.width, dimensions.height, imageModel)) {
            await journal?.write(traceId, 'image.rejected', { reason: 'image_dimensions', mime: decoded.mime, ...dimensions });
            throw new CoverError('coverInvalid', 'image_dimensions');
          }
        } else {
          const data = await trackedFetch();
          decoded = cloudflare ? decodeCloudflareImage(data) : decodeCoverImage(data);
        }
        await imageUsage.finish(imageId, 'provider_image_received', true, dimensions);
      } catch (error) {
        await imageUsage.response(imageId, error?.httpStatus ?? null);
        await imageUsage.finish(imageId, !dispatched ? 'cancelled_before_dispatch' : signal.aborted ? 'aborted_outcome_unknown' : 'failed_outcome_unknown', !dispatched ? false : null); throw error;
      }
      await journal?.write(traceId, 'image.validated', { model: imageModel, mime: decoded.mime, encodedBytes: decoded.base64.length, ...(dimensions || { width: 1024, height: 1024 }) });
      return decoded;
    });
    // Neither raw upstream payloads nor private reasoning are ever forwarded.
    await journal?.write(traceId, 'job.completed', { status: 'ready', coverage: request.coverage, model: imageModel });
    return scene ? { ...sceneResult, prompt, image, model: imageModel } : { identity: request.identity, brief, image, coverage: request.coverage, model: imageModel };
  } };
}
