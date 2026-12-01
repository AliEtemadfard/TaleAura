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
  lastOpenedAt: number | null;
  reading: { V: View; K: Position; F: Position; boundary_revision: number };
};

let connection: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('ai-book', 1);
      let blocked = false;
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore('books', { keyPath: 'id' });
        db.createObjectStore('pdfs');
        db.createObjectStore('preferences');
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
export const removeBook = (id: string) => transaction<void>(['books', 'pdfs'], 'readwrite', tx => {
  tx.objectStore('books').delete(id); tx.objectStore('pdfs').delete(id);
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
