import { useEffect, useRef, useState } from 'react';
import { version as pdfjsVersion, type PDFDocumentProxy } from 'pdfjs-dist';
import { buildExtractedPage, type ExtractedPage, type ExtractionManifest } from './extraction';
import { beginExtraction, failExtractionPage, getExtractedPage, saveExtractedPage, stopExtraction, type Book, type ExtractionMode } from './storage';
import type { MessageKey } from './i18n';

function yieldToReading(signal: AbortSignal, delay = 40) {
  return new Promise<void>(resolve => {
    const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
    const timer = setTimeout(finish, delay);
    signal.addEventListener('abort', finish, { once: true });
    if (signal.aborted) finish();
  });
}

export async function extractIncrementally(pdf: PDFDocumentProxy, book: Book, mode: ExtractionMode, signal: AbortSignal,
  preferredPage: () => number, changed: (manifest: ExtractionManifest) => void) {
  await yieldToReading(signal, 120);
  if (signal.aborted) return;
  let manifest = await beginExtraction(book, pdfjsVersion, mode);
  if (!manifest) return;
  changed(manifest);
  if (manifest.status === 'complete' || manifest.status === 'failed') return manifest;
  try {
    const labels = await pdf.getPageLabels().catch(() => null);
    while (!signal.aborted) {
      await yieldToReading(signal);
      if (signal.aborted) break;
      const pending = Array.from({ length: book.pageCount }, (_, index) => index)
        .filter(index => !manifest!.completedPages.includes(index) && !manifest!.failedPages.includes(index));
      if (!pending.length) break;
      const current = preferredPage();
      const index = pending.includes(current) ? current : pending[0];
      let result: ExtractedPage;
      try {
        const page = await pdf.getPage(index + 1);
        const content = await page.getTextContent({ disableNormalization: true, includeMarkedContent: true });
        if (signal.aborted) break;
        result = buildExtractedPage({ documentId: book.id, generationId: manifest.generationId, pdfPageIndex: index,
          pageCount: book.pageCount, pdfjsVersion, printedPageLabel: labels?.[index] ?? null, content,
          viewBox: [...page.view], rotation: page.rotate, viewportTransform: [...page.getViewport({ scale: 1 }).transform] });
      } catch {
        if (signal.aborted) break;
        const next = await failExtractionPage(manifest, index);
        if (!next) return;
        manifest = next; changed(manifest); continue;
      }
      if (signal.aborted) break;
      const next = await saveExtractedPage(manifest, result);
      if (!next) return;
      manifest = next; changed(manifest);
    }
    if (!signal.aborted) {
      const next = await stopExtraction(manifest, false);
      if (next) changed(next);
      return next;
    }
  } finally {
    if (signal.aborted) await stopExtraction(manifest, true).catch(() => {});
  }
}

export function useExtraction(pdf: PDFDocumentProxy | null, book: Book, pageIndex: number) {
  const [manifest, setManifest] = useState<ExtractionManifest | null>(null);
  const [page, setPage] = useState<ExtractedPage | null>(null);
  const [issue, setIssue] = useState<MessageKey | null>(null);
  const [action, setAction] = useState<{ mode: ExtractionMode; revision: number }>({ mode: 'resume', revision: 0 });
  const currentPage = useRef(pageIndex);
  currentPage.current = pageIndex;
  useEffect(() => {
    setManifest(null); setPage(null); setIssue(null);
    if (!pdf) return;
    let active = true;
    const controller = new AbortController();
    void extractIncrementally(pdf, book, action.mode, controller.signal, () => currentPage.current, next => {
      if (active) setManifest(next);
    }).then(result => {
      if (active && !result) setIssue('textSessionChanged');
    }).catch(() => { if (active) setIssue('textStorageError'); });
    return () => { active = false; controller.abort(); };
  }, [pdf, book.id, book.instanceId, action]);

  const generationId = manifest?.generationId;
  const completed = manifest?.completedPages.includes(pageIndex) ?? false;
  useEffect(() => {
    let active = true;
    setPage(null);
    if (generationId && completed) {
      void getExtractedPage(book.id, generationId, pageIndex).then(value => {
        if (active) {
          setPage(value ?? null);
          if (!value) setIssue('textSessionChanged');
        }
      }).catch(() => { if (active) setIssue('textStorageError'); });
    }
    return () => { active = false; };
  }, [book.id, generationId, pageIndex, completed]);
  return { manifest, issue,
    page: page?.pdfPageIndex === pageIndex && page.generationId === generationId ? page : null,
    restart: (mode: ExtractionMode) => setAction(previous => ({ mode, revision: previous.revision + 1 })) };
}
