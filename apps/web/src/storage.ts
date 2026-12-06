import { EXTRACTION_SCHEMA_VERSION, EXTRACTION_VERSION, type ExtractedPage, type ExtractionManifest } from './extraction';
import { comparePosition, identityOf, rememberTurn, sameRequest, type Conversation, type RequestIdentity, type Snapshot, type Turn } from './companion';
import { coverMatches, type CoverRecord, type CoverIdentity } from './cover';
import { emptyScenes, eligibleScenes, sceneIdentityMatches, validateScenePlan, scenePrompt, type SceneLibrary, type SceneRequest, type SceneResult } from './scene';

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
  reading: { V: View; K: Position; F: Position; boundary_revision: number; boundary_generation?: string };
};

let connection: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('ai-book', 5);
      let blocked = false;
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs');
        if (!db.objectStoreNames.contains('preferences')) db.createObjectStore('preferences');
        if (!db.objectStoreNames.contains('conversations')) db.createObjectStore('conversations', { keyPath: 'documentId' });
        if (!db.objectStoreNames.contains('covers')) db.createObjectStore('covers', { keyPath: 'documentId' });
        if (!db.objectStoreNames.contains('scenes')) db.createObjectStore('scenes', { keyPath: 'documentId' });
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
export const addBook = (book: Book, pdf: Blob) => transaction<void>(['books', 'pdfs', 'covers'], 'readwrite', tx => {
  tx.objectStore('books').add(book); tx.objectStore('pdfs').add(pdf, book.id);
  tx.objectStore('covers').put(queuedCover(book));
});
export const removeBook = (id: string) => transaction<void>(['books', 'pdfs', 'extractions', 'extractedPages', 'conversations', 'covers', 'scenes'], 'readwrite', tx => {
  tx.objectStore('books').delete(id); tx.objectStore('pdfs').delete(id); tx.objectStore('extractions').delete(id);
  tx.objectStore('conversations').delete(id);
  tx.objectStore('covers').delete(id);
  tx.objectStore('scenes').delete(id);
  deleteExtractedPages(tx, id);
}).then(() => notifyCompanion());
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
  transaction<ExtractionManifest | undefined>(['books', 'extractions', 'extractedPages', 'conversations', 'covers', 'scenes'], 'readwrite', (tx, done) => {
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
          tx.objectStore('conversations').delete(book.id);
          tx.objectStore('scenes').delete(book.id);
          const cover = tx.objectStore('covers').get(book.id);
          cover.onsuccess = () => {
            const previousCover: CoverRecord | undefined = cover.result;
            if (previousCover?.generationId && previousCover.status !== 'cancelled') tx.objectStore('covers').put(queuedCover(book));
          };
          // Partial offsets cannot survive a generation replacement. Fail closed.
          if (existing.reading.K.offset > 0) books.put({ ...existing, reading: { ...existing.reading,
            K: { pdf_page_index: existing.reading.K.pdf_page_index, offset: 0 },
            boundary_revision: existing.reading.boundary_revision + 1, boundary_generation: undefined } });
          manifest = { documentId: book.id, bookInstanceId: book.instanceId, generationId: crypto.randomUUID(),
            extractionVersion: EXTRACTION_VERSION, schemaVersion: EXTRACTION_SCHEMA_VERSION, pdfjsVersion, pageCount: book.pageCount,
            status: 'processing', completedPages: [], failedPages: [], updatedAt: Date.now() };
        }
        manifests.put(manifest); done(manifest);
      };
    };
  }).then(value => { notifyCompanion(); return value; });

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
  }).then(value => { notifyCompanion(); return value; });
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

// Notifications are hints only. Every request/delivery is checked transactionally.
function notifyCompanion() {
  window.dispatchEvent(new Event('taleaura-state'));
  if (typeof BroadcastChannel !== 'undefined') { const channel = new BroadcastChannel('taleaura-state'); channel.postMessage('changed'); channel.close(); }
}
export function subscribeCompanion(changed: () => void) {
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('taleaura-state') : null;
  if (channel) channel.onmessage = changed;
  window.addEventListener('taleaura-state', changed); window.addEventListener('focus', changed);
  return () => { channel?.close(); window.removeEventListener('taleaura-state', changed); window.removeEventListener('focus', changed); };
}

function readChatState(tx: IDBTransaction, id: string, instanceId: string, done: (state: Snapshot | undefined) => void) {
  const bookRequest = tx.objectStore('books').get(id);
  bookRequest.onsuccess = () => {
    const book: Book | undefined = bookRequest.result;
    if (!book || book.instanceId !== instanceId) { done(undefined); return; }
    const manifestRequest = tx.objectStore('extractions').get(id);
    manifestRequest.onsuccess = () => {
      const manifest: ExtractionManifest | undefined = manifestRequest.result;
      if (!manifest || manifest.bookInstanceId !== instanceId) { done(undefined); return; }
      const chatRequest = tx.objectStore('conversations').get(id);
      chatRequest.onsuccess = () => {
        const previous: Conversation | undefined = chatRequest.result;
        const conversation = previous?.instanceId === instanceId ? previous : { documentId: id, instanceId, epoch: crypto.randomUUID(), turns: [] };
        // A missing conversation gets a durable epoch before a request can start.
        if (tx.mode === 'readwrite' && previous?.instanceId !== instanceId) tx.objectStore('conversations').put(conversation);
        done({ book, generationId: manifest.generationId, conversation, pages: [] });
      };
    };
  };
}
export function getChatState(book: Pick<Book, 'id' | 'instanceId'>) {
  return transaction<Snapshot | undefined>(['books', 'extractions', 'conversations'], 'readwrite', (tx, done) => readChatState(tx, book.id, book.instanceId, done));
}
export function getCompanionSnapshot(book: Book) {
  return transaction<Snapshot | undefined>(['books', 'extractions', 'conversations', 'extractedPages'], 'readwrite', (tx, done) => {
    readChatState(tx, book.id, book.instanceId, state => {
      if (!state) { done(undefined); return; }
      const K = state.book.reading.K;
      const last = K.pdf_page_index - (K.offset === 0 ? 1 : 0);
      if (last < 0) { done(state); return; }
      // No page beyond K is even read from storage for retrieval.
      const range = IDBKeyRange.bound([book.id, state.generationId, 0], [book.id, state.generationId, last]);
      const cursor = tx.objectStore('extractedPages').openCursor(range);
      cursor.onsuccess = () => {
        const current = cursor.result;
        if (current) { state.pages.push(current.value); current.continue(); }
        else done(state);
      };
    });
  });
}
export function setBoundary(book: Book, targetPageEnd: number, correction: boolean) {
  return transaction<Book | undefined>(['books', 'scenes'], 'readwrite', (tx, done) => {
    const store = tx.objectStore('books'), request = store.get(book.id);
    request.onsuccess = () => {
      const latest: Book | undefined = request.result;
      if (!latest || latest.instanceId !== book.instanceId || latest.reading.boundary_revision !== book.reading.boundary_revision) { done(undefined); return; }
      if (!Number.isSafeInteger(targetPageEnd) || targetPageEnd < 0 || targetPageEnd > latest.pageCount) { done(undefined); return; }
      const K = { pdf_page_index: targetPageEnd, offset: 0 };
      const order = comparePosition(K, latest.reading.K);
      if ((correction && order > 0) || (!correction && order < 0)) { done(undefined); return; }
      const updated: Book = { ...latest, reading: { ...latest.reading, K,
        F: comparePosition(K, latest.reading.F) > 0 ? K : latest.reading.F,
        boundary_generation: undefined, boundary_revision: latest.reading.boundary_revision + 1 } };
      store.put(updated);
      // Correction permanently drops later visual anchors/assets. Re-extending
      // K cannot silently revive a discarded future description.
      const scenes = tx.objectStore('scenes').get(book.id);
      scenes.onsuccess = () => {
        const library: SceneLibrary | undefined = scenes.result;
        if (library) {
          const current = { documentId: book.id, instanceId: book.instanceId, generationId: library.generationId, boundary: K,
            boundaryRevision: updated.reading.boundary_revision, conversationEpoch: library.epoch };
          tx.objectStore('scenes').put({ ...eligibleScenes(library, current), revision: library.revision + 1, lease: undefined });
        }
        done(updated);
      };
    };
  }).then(value => { notifyCompanion(); return value; });
}
export function saveChatTurn(book: Book, turn: Turn) {
  return transaction<boolean>(['books', 'extractions', 'conversations'], 'readwrite', (tx, done) => {
    readChatState(tx, book.id, book.instanceId, state => {
      // The captured view ceiling is validated by the live reader and retained
      // on the turn; durable K/revision/instance/epoch still guard this write.
      if (!state || !sameRequest({ ...turn.request, contextBoundary: undefined }, identityOf(state))) { done(false); return; }
      tx.objectStore('conversations').put(rememberTurn(state.conversation, turn)); done(true);
    });
  }).then(value => { notifyCompanion(); return value; });
}
export function clearConversation(book: Book) {
  return transaction<void>(['books', 'conversations', 'scenes'], 'readwrite', (tx, done) => {
    const request = tx.objectStore('books').get(book.id);
    request.onsuccess = () => {
      if (request.result?.instanceId !== book.instanceId) { tx.abort(); return; }
      tx.objectStore('conversations').put({ documentId: book.id, instanceId: book.instanceId, epoch: crypto.randomUUID(), turns: [] }); done();
      tx.objectStore('scenes').delete(book.id);
    };
  }).then(() => notifyCompanion());
}

// K-gated visual continuity is separate from whole-book covers and chat text.
function readScenes(tx: IDBTransaction, book: Book, done: (value: { snapshot: Snapshot; library: SceneLibrary } | undefined) => void) {
  readChatState(tx, book.id, book.instanceId, snapshot => {
    if (!snapshot) { done(undefined); return; }
    const lookup = tx.objectStore('scenes').get(book.id);
    lookup.onsuccess = () => {
      const saved: SceneLibrary | undefined = lookup.result;
      const library = saved?.instanceId === book.instanceId && saved.generationId === snapshot.generationId && saved.epoch === snapshot.conversation.epoch ? saved : emptyScenes(snapshot);
      done({ snapshot, library });
    };
  });
}
export function getSceneState(book: Book, pageIndex = book.reading.V.pdf_page_index) {
  return transaction<{ snapshot: Snapshot; library: SceneLibrary } | undefined>(['books', 'extractions', 'conversations', 'scenes'], 'readwrite', (tx, done) => readScenes(tx, book, value => {
    done(value ? { ...value, library: eligibleScenes(value.library, identityOf(value.snapshot, pageIndex)) } : undefined);
  }));
}
export function claimScene(book: Book, request: SceneRequest) {
  return transaction<boolean>(['books', 'extractions', 'conversations', 'scenes'], 'readwrite', (tx, done) => readScenes(tx, book, value => {
    if (!value || !sceneIdentityMatches(identityOf(value.snapshot, request.pageIndex), request.identity) || value.library.revision !== request.libraryRevision ||
      (value.library.lease && value.library.lease.until > Date.now() && value.library.lease.jobId !== request.jobId)) { done(false); return; }
    // An explicit new request on an earlier page starts from only that page's
    // eligible catalog. Keep a future description from colliding with a newly
    // introduced earlier version of the same identity. Navigation alone never
    // deletes anything; existing eligible cached visits need no new claim.
    tx.objectStore('scenes').put({ ...eligibleScenes(value.library, request.identity), lease: { jobId: request.jobId, until: Date.now() + 210000 } }); done(true);
  })).then(ok => { if (ok) notifyCompanion(); return ok; });
}
export function releaseScene(book: Book, jobId: string) {
  return transaction<void>(['books', 'extractions', 'conversations', 'scenes'], 'readwrite', (tx, done) => readScenes(tx, book, value => {
    if (value?.library.lease?.jobId === jobId) tx.objectStore('scenes').put({ ...value.library, lease: undefined });
    done();
  }));
}
export function saveSceneResult(book: Book, request: SceneRequest, result: SceneResult, image?: Blob) {
  const plan = validateScenePlan(result.plan, request);
  if (!sceneIdentityMatches(request.identity, result.identity) || result.pageIndex !== request.pageIndex || result.jobId !== request.jobId || result.libraryRevision !== request.libraryRevision ||
    (plan.decision === 'generate' && (!image || result.prompt !== scenePrompt(plan, request)))) throw new Error('sceneInvalid');
  return transaction<boolean>(['books', 'extractions', 'conversations', 'scenes'], 'readwrite', (tx, done) => readScenes(tx, book, value => {
    if (!value || !sceneIdentityMatches(identityOf(value.snapshot, request.pageIndex), request.identity) || value.snapshot.book.reading.V.pdf_page_index !== request.pageIndex ||
      value.library.revision !== request.libraryRevision || value.library.lease?.jobId !== request.jobId || value.library.lease.until < Date.now()) { done(false); return; }
    const { library } = value, envelope = { identity: request.identity, pageIndex: request.pageIndex };
    const entities = [...library.entities, ...plan.entities.map(e => ({ ...e, envelope, source: request.sources.find(s => s.id === e.sourceId)! }))];
    if (entities.length > 120) { done(false); return; }
    const assets = [...library.assets];
    if (plan.decision === 'reuse' && !assets.some(a => a.id === plan.reuseId)) { done(false); return; }
    if (plan.decision === 'generate') assets.push({ id: request.jobId, envelope, label: plan.label, description: plan.description,
      prompt: result.prompt!, entityIds: plan.entityIds, sources: request.sources, image: image!, model: result.model!, createdAt: Date.now() });
    // Bound private storage, retaining first visual anchors for the book.
    const retained = assets.slice(-24), ids = new Set(retained.map(a => a.id));
    const visit = { envelope, decision: plan.decision, assetId: plan.decision === 'generate' ? request.jobId : plan.reuseId, createdAt: Date.now(), ...(plan.notice ? { notice: plan.notice } : {}) };
    const visits = [...library.visits, visit].filter(v => !v.assetId || ids.has(v.assetId)).slice(-240);
    tx.objectStore('scenes').put({ ...library, entities, assets: retained, visits, lease: undefined, revision: library.revision + 1 }); done(true);
  })).then(ok => { if (ok) notifyCompanion(); return ok; });
}
export function clearScenes(book: Book) {
  return transaction<void>(['books', 'extractions', 'conversations', 'scenes'], 'readwrite', (tx, done) => readScenes(tx, book, value => {
    if (value) tx.objectStore('scenes').put({ ...emptyScenes(value.snapshot), revision: value.library.revision + 1 });
    done();
  })).then(() => notifyCompanion());
}

// Cover-only whole-book store. Deliberately separate from K-gated chat/memory.
function queuedCover(book: Pick<Book, 'id' | 'instanceId'>): CoverRecord {
  return { documentId: book.id, instanceId: book.instanceId, jobId: crypto.randomUUID(), status: 'queued', updatedAt: Date.now() };
}
export function listCovers() {
  return transaction<CoverRecord[]>(['books', 'covers', 'extractions'], 'readonly', (tx, done) => {
    const books = tx.objectStore('books').getAll();
    books.onsuccess = () => {
      const manifests = tx.objectStore('extractions').getAll();
      manifests.onsuccess = () => {
        const request = tx.objectStore('covers').getAll();
        request.onsuccess = () => done((request.result as CoverRecord[]).filter(c => books.result.some(b => b.id === c.documentId && b.instanceId === c.instanceId) &&
          (c.status !== 'ready' || manifests.result.some(m => m.documentId === c.documentId && m.bookInstanceId === c.instanceId && m.generationId === c.generationId))));
      };
    };
  });
}
export function requestCover(book: Book, cancel = false) {
  return transaction<void>(['books', 'covers'], 'readwrite', (tx, done) => {
    const req = tx.objectStore('books').get(book.id);
    req.onsuccess = () => {
      if (req.result?.instanceId !== book.instanceId) { done(); return; }
      const current = tx.objectStore('covers').get(book.id);
      current.onsuccess = () => {
        if (!cancel && ['working', 'queued'].includes(current.result?.status)) { done(); return; }
        tx.objectStore('covers').put({ ...queuedCover(book), status: cancel ? 'cancelled' : 'queued' }); done();
      };
    };
  }).then(() => notifyCompanion());
}
export function claimCover(book: Book, jobId: string) {
  return transaction<CoverRecord | undefined>(['books', 'covers'], 'readwrite', (tx, done) => {
    const req = tx.objectStore('books').get(book.id);
    req.onsuccess = () => {
      if (req.result?.instanceId !== book.instanceId) { done(undefined); return; }
      const lookup = tx.objectStore('covers').get(book.id);
      lookup.onsuccess = () => {
        const c: CoverRecord | undefined = lookup.result;
        if (!c || c.jobId !== jobId || (c.status !== 'queued' && !(c.status === 'working' && (c.leaseUntil ?? 0) < Date.now()))) { done(undefined); return; }
        const next: CoverRecord = { ...queuedCover(book), status: 'working', leaseUntil: Date.now() + 120_000 };
        tx.objectStore('covers').put(next); done(next);
      };
    };
  }).then(value => { if (value) notifyCompanion(); return value; });
}
export function updateCover(book: Book, jobId: string, patch: Partial<Pick<CoverRecord, 'generationId' | 'status' | 'image' | 'brief' | 'coverage' | 'error'>>) {
  return transaction<boolean>(['books', 'covers', 'extractions'], 'readwrite', (tx, done) => {
    const req = tx.objectStore('books').get(book.id);
    req.onsuccess = () => {
      if (req.result?.instanceId !== book.instanceId) { done(false); return; }
      const lookup = tx.objectStore('covers').get(book.id);
      lookup.onsuccess = () => {
        const c: CoverRecord | undefined = lookup.result;
        if (!c || c.jobId !== jobId || c.status !== 'working') { done(false); return; }
        const manifest = tx.objectStore('extractions').get(book.id);
        manifest.onsuccess = () => {
          const generationId = patch.generationId ?? c.generationId;
          if (generationId && (manifest.result?.generationId !== generationId || manifest.result?.bookInstanceId !== book.instanceId)) { done(false); return; }
          tx.objectStore('covers').put({ ...c, ...patch, updatedAt: Date.now(), leaseUntil: Date.now() + 120_000 }); done(true);
        };
      };
    };
  }).then(value => { if (value && Object.keys(patch).length) notifyCompanion(); return value; });
}
export function getCoverPages(identity: CoverIdentity) {
  return transaction<ExtractedPage[] | undefined>(['books', 'covers', 'extractions', 'extractedPages'], 'readonly', (tx, done) => {
    const book = tx.objectStore('books').get(identity.documentId);
    book.onsuccess = () => {
      if (book.result?.instanceId !== identity.instanceId) { done(undefined); return; }
      const manifest = tx.objectStore('extractions').get(identity.documentId);
      manifest.onsuccess = () => {
        if (manifest.result?.generationId !== identity.generationId || manifest.result?.bookInstanceId !== identity.instanceId) { done(undefined); return; }
        const cover = tx.objectStore('covers').get(identity.documentId);
        cover.onsuccess = () => {
          if (!cover.result || cover.result.status !== 'working' || !coverMatches(cover.result, identity)) { done(undefined); return; }
          const pages = tx.objectStore('extractedPages').getAll(IDBKeyRange.bound([identity.documentId, identity.generationId, 0], [identity.documentId, identity.generationId, 999]));
          pages.onsuccess = () => done(pages.result);
        };
      };
    };
  });
}
