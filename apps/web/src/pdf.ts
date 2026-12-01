import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { MessageKey } from './i18n';

GlobalWorkerOptions.workerSrc = workerUrl;
export class ReaderError extends Error {
  constructor(public key: MessageKey) { super(key); }
}

export function loadPdf(data: ArrayBuffer) {
  const task = getDocument({
    data: new Uint8Array(data),
    cMapUrl: '/pdfjs/cmaps/', cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/',
    isEvalSupported: false, enableXfa: false,
  });
  const protectedFile = new Promise<never>((_, reject) => {
    task.onPassword = () => {
      reject(new ReaderError('passwordError'));
      void task.destroy().catch(() => {});
    };
  });
  const promise = Promise.race([task.promise, protectedFile]).catch(error => {
    throw error instanceof ReaderError ? error : new ReaderError('loadError');
  });
  return { task, promise };
}

export async function inspectPdf(file: File) {
  if (!file.name.toLowerCase().endsWith('.pdf')) throw new ReaderError('invalidPdf');
  if (file.size > 50 * 1024 * 1024) throw new ReaderError('sizeError');
  const header = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer());
  if (!header.includes('%PDF-')) throw new ReaderError('invalidPdf');
  if (!globalThis.crypto?.subtle) throw new ReaderError('browserError');
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const id = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  const { task, promise } = loadPdf(buffer);
  try {
    const pdf = await promise;
    if (pdf.numPages > 1000) throw new ReaderError('pageLimitError');
    // Parsing the first page catches common damaged inputs, without text extraction.
    await pdf.getPage(1);
    return { id, pageCount: pdf.numPages };
  } finally { await task.destroy().catch(() => {}); }
}
