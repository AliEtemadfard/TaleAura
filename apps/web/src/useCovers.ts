import { useCallback, useEffect, useRef, useState } from 'react';
import { buildCoverRequest, coverMatches, validateCoverBrief, validIllustrationSize, type CoverRecord } from './cover';
import { claimCover, getCoverPages, getPdf, listCovers, subscribeCompanion, updateCover, type Book } from './storage';
import type { MessageKey } from './i18n';

const errors: MessageKey[] = ['coverSetup', 'coverNoText', 'coverInvalid', 'coverUnavailable', 'coverInterrupted', 'chatRateLimit', 'chatCredentials', 'chatGatewayDenied', 'chatProviderDenied', 'chatModelUnavailable', 'chatBusy', 'chatTimeout', 'gptSignInRequired', 'gptPermissionRequired', 'gptStorageError', 'codexModelUnavailable', 'codexReasoningUnavailable', 'codexCatalogUnavailable', 'codexMissing', 'codexUnavailable', 'codexImageUnavailable', 'codexChatGPTRequired'];
export function coverErrorKey(error?: string): MessageKey { return errors.includes(error as MessageKey) ? error as MessageKey : 'coverUnavailable'; }
export function reportCoverDebug(traceId: string, event: 'client.image_decoded' | 'client.cover_saved' | 'client.cover_rendered' | 'client.cover_failed', data: Record<string, string | number>) {
  void fetch('/api/companion/cover-debug', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ traceId, event, data }) }).catch(() => {});
}

export function useCovers(books: Book[]) {
  const [covers, setCovers] = useState<CoverRecord[]>([]);
  const running = useRef<{ documentId: string; jobId?: string; controller: AbortController } | null>(null);
  const alive = useRef(true);
  const refresh = useCallback(async () => {
    const records = await listCovers();
    if (!alive.current) return;
    const current = running.current;
    if (current?.jobId && !records.some(c => c.documentId === current.documentId && c.jobId === current.jobId && c.status === 'working')) current.controller.abort();
    setCovers(records);
  }, []);
  useEffect(() => {
    alive.current = true;
    const update = () => { void refresh().catch(() => {}); };
    update();
    const unsubscribe = subscribeCompanion(update);
    const timer = setInterval(update, 30_000); // Recover an expired tab lease; no automatic provider retry.
    return () => { alive.current = false; unsubscribe(); clearInterval(timer); running.current?.controller.abort(); };
  }, [refresh]);
  useEffect(() => { void refresh().catch(() => {}); }, [books, refresh]);
  useEffect(() => {
    if (running.current || !alive.current) return;
    const queued = covers.find(c => c.status === 'queued' || (c.status === 'working' && (c.leaseUntil ?? 0) < Date.now()));
    const book = books.find(b => b.id === queued?.documentId && b.instanceId === queued.instanceId);
    if (!queued || !book) return;
    if (queued.status === 'working') {
      void updateCover(book, queued.jobId, { status: 'error', error: 'coverInterrupted' }).then(() => refresh()).catch(() => {});
      return;
    }
    const controller = new AbortController();
    const job = { documentId: book.id, jobId: undefined as string | undefined, controller };
    running.current = job;
    void (async () => {
      const claimed = await claimCover(book, queued.jobId);
      if (!claimed) return;
      job.jobId = claimed.jobId;
      let heartbeat: ReturnType<typeof setInterval> | undefined;
      let loading: { destroy: () => Promise<void> } | undefined;
      const check = () => { if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError'); };
      try {
        check();
        heartbeat = setInterval(() => { void updateCover(book, claimed.jobId, {}).then(ok => { if (!ok) controller.abort(); }).catch(() => controller.abort()); }, 30_000);
        const status = await fetch('/api/companion/status', { signal: controller.signal, cache: 'no-store' }).then(r => r.json());
        if (!status.coversConfigured) throw new Error('coverSetup');
        const [{ loadPdf }, { extractIncrementally }] = await Promise.all([import('./pdf'), import('./useExtraction')]);
        const blob = await getPdf(book.id); check();
        if (!blob) throw new Error('coverUnavailable');
        const document = loadPdf(await blob.arrayBuffer()); loading = document.task;
        const pdf = await document.promise; check();
        const manifest = await extractIncrementally(pdf, book, 'retry', controller.signal, () => 0, () => {}); check();
        if (!manifest || !await updateCover(book, claimed.jobId, { generationId: manifest.generationId })) return;
        const identity = { documentId: book.id, instanceId: book.instanceId, generationId: manifest.generationId, jobId: claimed.jobId };
        const pages = await getCoverPages(identity); check();
        if (!pages) return;
        const request = buildCoverRequest(identity, pages, book.pageCount);
        const deadline = setTimeout(() => controller.abort(), 185_000);
        try {
          const response = await fetch('/api/companion/cover', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Taleaura-cover-trace': claimed.jobId }, signal: controller.signal, body: JSON.stringify(request) });
          const result = await response.json(); check();
          if (!response.ok) throw new Error(coverErrorKey(result.error));
          if (!result.identity || !coverMatches(result.identity, identity) || !['image/png', 'image/jpeg'].includes(result.image?.mime) || typeof result.image?.base64 !== 'string' || result.image.base64.length > 12_000_000) throw new Error('coverInvalid');
          const brief = validateCoverBrief(result.brief, request);
          const bytes = Uint8Array.from(atob(result.image.base64), char => char.charCodeAt(0));
          const image = new Blob([bytes], { type: result.image.mime });
          const bitmap = await createImageBitmap(image);
          const { width, height } = bitmap;
          const validSize = validIllustrationSize(width, height, result.model);
          bitmap.close(); check();
          if (!validSize) throw new Error('coverInvalid');
          reportCoverDebug(claimed.jobId, 'client.image_decoded', { mime: image.type, width, height });
          if (await updateCover(book, claimed.jobId, { status: 'ready', image, brief, coverage: request.coverage })) reportCoverDebug(claimed.jobId, 'client.cover_saved', { mime: image.type, width, height });
        } finally { clearTimeout(deadline); }
      } catch (error) {
        if (job.jobId) reportCoverDebug(job.jobId, 'client.cover_failed', { error: controller.signal.aborted ? 'coverInterrupted' : coverErrorKey(error instanceof Error ? error.message : undefined) });
        if (alive.current) await updateCover(book, claimed.jobId, { status: 'error', error: controller.signal.aborted ? 'coverInterrupted' : coverErrorKey(error instanceof Error ? error.message : undefined) }).catch(() => {});
        // Interrupted working records retain a lease; explicit cancellation rotates
        // the job identity immediately, and reload recovery waits for lease expiry.
      } finally { clearInterval(heartbeat); await loading?.destroy().catch(() => {}); }
    })().catch(() => {}).finally(() => { if (running.current === job) running.current = null; void refresh().catch(() => {}); });
  }, [books, covers, refresh]);
  return { covers, refresh };
}
