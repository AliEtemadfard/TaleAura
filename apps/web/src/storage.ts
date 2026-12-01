import { EXTRACTION_SCHEMA_VERSION, EXTRACTION_VERSION, type ExtractedPage, type ExtractionManifest } from './extraction';

export type Zoom = 'width' | number;
export type Position = { pdf_page_index: number; offset: number };
export type View = { pdf_page_index: number; zoom_or_fit: Zoom };
export type Book = {
  id: string;
  filename: string;
  title: string;
  pageCount: number;
  size: number;
  importedAt: number;
  instanceId: string;
  lastOpenedAt: number | null;
  reading: { V: View; K: Position; F: Position; boundary_revision: number };
};

let connection: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('ai-book', 2);
      let blocked = false;
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs');
        if (!db.objectStoreNames.contains('preferences')) db.createObjectStore('preferences');
        if (!db.objectStoreNames.contains('extractions')) db.createObjectStore('extractions', { keyPath: 'documentId' });
        if (!db.objectStoreNames.contains('extractedPages')) {
          const pages = db.createObjectStore('extractedPages', { keyPath: ['documentId', 'generationId', 'pdfPageIndex'] });
          pages.createIndex('documentId', 'documentId');
        }
        // Add a deletion/reimport epoch without changing existing bytes or V/K/F.
        const cursor = request.transaction!.objectStore('books').openCursor();
        cursor.onsuccess = () => {
          const current = cursor.result;
          if (!current) return;
          if (!current.value.instanceId) current.update({ ...current.value, instanceId: crypto.randomUUID() });
          current.continue();
        };
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) { db.close(); return; }
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => { blocked = true; reject(new Error('storage-blocked')); };
    }).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

// Resolve on transaction completion, not request success: quota/commit failures matter.
async function transaction<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction, done: (value: T) => void) => void): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let value: T;
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(tx.error ?? new Error('transaction-aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('transaction-error'));
    try { work(tx, result => { value = result; }); }
    catch (error) { tx.abort(); reject(error); }
  });
}

export const listBooks = () => transaction<Book[]>(['books'], 'readonly', (tx, done) => {
  const req = tx.objectStore('books').getAll();
  req.onsuccess = () => done((req.result as Book[]).sort((a, b) => (b.lastOpenedAt ?? b.importedAt) - (a.lastOpenedAt ?? a.importedAt)));
});
export const getBook = (id: string) => transaction<Book | undefined>(['books'], 'readonly', (tx, done) => {
  const req = tx.objectStore('books').get(id); req.onsuccess = () => done(req.result);
});
export const getPdf = (id: string) => transaction<Blob | undefined>(['pdfs'], 'readonly', (tx, done) => {
  const req = tx.objectStore('pdfs').get(id); req.onsuccess = () => done(req.result);
});
export const addBook = (book: Book, pdf: Blob) => transaction<void>(['books', 'pdfs'], 'readwrite', tx => {
  tx.objectStore('books').add(book); tx.objectStore('pdfs').add(pdf, book.id);
});
export const removeBook = (id: string) => transaction<void>(['books', 'pdfs', 'extractions', 'extractedPages'], 'readwrite', tx => {
  tx.objectStore('books').delete(id); tx.objectStore('pdfs').delete(id); tx.objectStore('extractions').delete(id);
  deleteExtractedPages(tx, id);
});
export const saveView = (id: string, V: View) => transaction<Book>(['books'], 'readwrite', (tx, done) => {
  const store = tx.objectStore('books');
  const req = store.get(id);
  req.onsuccess = () => {
    const book: Book | undefined = req.result;
    if (!book) { tx.abort(); return; }
    // Read the latest record and write V only. K/F must never follow navigation.
    const updated: Book = { ...book, lastOpenedAt: Date.now(), reading: { ...book.reading, V } };
    store.put(updated); done(updated);
  };
});
export const getLanguage = () => transaction<unknown>(['preferences'], 'readonly', (tx, done) => {
  const req = tx.objectStore('preferences').get('language'); req.onsuccess = () => done(req.result);
});
export const saveLanguage = (language: string) => transaction<void>(['preferences'], 'readwrite', tx => {
  tx.objectStore('preferences').put(language, 'language');
});
function deleteExtractedPages(tx: IDBTransaction, id: string) {
  const store = tx.objectStore('extractedPages');
  const cursor = store.index('documentId').openKeyCursor(IDBKeyRange.only(id));
  cursor.onsuccess = () => {
    const current = cursor.result;
    if (current) { store.delete(current.primaryKey); current.continue(); }
  };
}

export type ExtractionMode = 'resume' | 'retry' | 'regenerate';
export const beginExtraction = (book: Book, pdfjsVersion: string, mode: ExtractionMode) =>
  transaction<ExtractionManifest | undefined>(['books', 'extractions', 'extractedPages'], 'readwrite', (tx, done) => {
    const books = tx.objectStore('books'), manifests = tx.objectStore('extractions');
    const request = books.get(book.id);
    request.onsuccess = () => {
      const existing: Book | undefined = request.result;
      if (!existing || existing.instanceId !== book.instanceId) { done(undefined); return; }
      const lookup = manifests.get(book.id);
      lookup.onsuccess = () => {
        const previous: ExtractionManifest | undefined = lookup.result;
        const reusable = previous && previous.bookInstanceId === book.instanceId && previous.extractionVersion === EXTRACTION_VERSION && previous.schemaVersion === EXTRACTION_SCHEMA_VERSION && previous.pdfjsVersion === pdfjsVersion && previous.pageCount === book.pageCount;
        let manifest: ExtractionManifest;
        if (reusable && mode !== 'regenerate') {
          manifest = previous;
          if (mode === 'retry' || (manifest.status !== 'complete' && manifest.status !== 'failed')) {
            manifest = { ...manifest, status: 'processing', failedPages: [], updatedAt: Date.now() };
          }
        } else {
          deleteExtractedPages(tx, book.id);
          manifest = { documentId: book.id, bookInstanceId: book.instanceId, generationId: crypto.randomUUID(),
            extractionVersion: EXTRACTION_VERSION, schemaVersion: EXTRACTION_SCHEMA_VERSION, pdfjsVersion, pageCount: book.pageCount,
            status: 'processing', completedPages: [], failedPages: [], updatedAt: Date.now() };
        }
        manifests.put(manifest); done(manifest);
      };
    };
  });

// Every publication and terminal-state write rechecks both the book epoch and
// generation within the SAME transaction as the write. Deleted/reimported books
// and stale tabs cannot resurrect or overwrite results from an old session.
function mutateExtraction(manifest: ExtractionManifest, change: (tx: IDBTransaction, current: ExtractionManifest) => ExtractionManifest) {
  return transaction<ExtractionManifest | undefined>(['books', 'extractions', 'extractedPages'], 'readwrite', (tx, done) => {
    const request = tx.objectStore('books').get(manifest.documentId);
    request.onsuccess = () => {
      if (request.result?.instanceId !== manifest.bookInstanceId) { done(undefined); return; }
      const lookup = tx.objectStore('extractions').get(manifest.documentId);
      lookup.onsuccess = () => {
        const current: ExtractionManifest | undefined = lookup.result;
        if (!current || current.generationId !== manifest.generationId || current.bookInstanceId !== manifest.bookInstanceId) { done(undefined); return; }
        const next = { ...change(tx, current), updatedAt: Date.now() };
        tx.objectStore('extractions').put(next); done(next);
      };
    };
  });
}

export function saveExtractedPage(manifest: ExtractionManifest, page: ExtractedPage) {
  if (page.documentId !== manifest.documentId || page.generationId !== manifest.generationId || page.extractionVersion !== manifest.extractionVersion || page.pdfPageIndex < 0 || page.pdfPageIndex >= manifest.pageCount) return Promise.resolve(undefined);
  return mutateExtraction(manifest, (tx, current) => {
    tx.objectStore('extractedPages').put(page);
    const completedPages = [...new Set([...current.completedPages, page.pdfPageIndex])].sort((a, b) => a - b);
    return { ...current, completedPages, failedPages: current.failedPages.filter(index => index !== page.pdfPageIndex), status: completedPages.length === current.pageCount ? 'complete' : 'processing' };
  });
}
export const failExtractionPage = (manifest: ExtractionManifest, page: number) => mutateExtraction(manifest, (_tx, current) => ({
  ...current, failedPages: current.completedPages.includes(page) ? current.failedPages : [...new Set([...current.failedPages, page])],
}));
export const stopExtraction = (manifest: ExtractionManifest, paused: boolean) => mutateExtraction(manifest, (_tx, current) => ({
  ...current, status: current.completedPages.length === current.pageCount ? 'complete' : current.failedPages.length ? 'failed' : paused ? 'paused' : 'failed',
}));
export const getExtractedPage = (documentId: string, generationId: string, pdfPageIndex: number) =>
  transaction<ExtractedPage | undefined>(['books', 'extractions', 'extractedPages'], 'readonly', (tx, done) => {
    const book = tx.objectStore('books').get(documentId);
    book.onsuccess = () => {
      if (!book.result) { done(undefined); return; }
      const current = tx.objectStore('extractions').get(documentId);
      current.onsuccess = () => {
        if (current.result?.generationId !== generationId || current.result?.bookInstanceId !== book.result.instanceId) { done(undefined); return; }
        const page = tx.objectStore('extractedPages').get([documentId, generationId, pdfPageIndex]);
        page.onsuccess = () => done(page.result);
      };
    };
  });
