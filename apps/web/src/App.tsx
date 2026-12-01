import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { translator, type Language, type MessageKey } from './i18n';
import { addBook, getBook, getLanguage, listBooks, removeBook, saveLanguage, saveView, type Book, type View } from './storage';

const Reader = lazy(() => import('./Reader'));
type Notice = { key: MessageKey; error?: boolean };

export function BookIcon({ large = false }: { large?: boolean }) {
  return <svg width={large ? 52 : 28} height={large ? 52 : 28} viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 8c-4-3-8-3-12-2v20c4-1 8-1 12 2m0-20c4-3 8-3 12-2v20c-4-1-8-1-12 2m0-20v20" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/><path d="M8 11c2-.2 3 0 5 1m6 0c2-1 3-1.2 5-1" stroke="currentColor" strokeWidth="1.2"/></svg>;
}

function Modal({ titleId, close, children }: { titleId: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => { dialog.close(); }; }, []);
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close(); }} className="modal">{children}</dialog>;
}

export default function App() {
  const [language, setLanguage] = useState<Language>('fa');
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeFailed, setRemoveFailed] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const picker = useRef<HTMLInputElement>(null);
  const t = translator(language);
  const number = (value: number) => new Intl.NumberFormat(language).format(value);
  const activeBook = books.find(book => book.id === activeId);

  useEffect(() => {
    let alive = true;
    void Promise.allSettled([listBooks(), getLanguage()]).then(([library, preference]) => {
      if (!alive) return;
      if (library.status === 'fulfilled') setBooks(library.value);
      else setNotice({ key: 'storageError', error: true });
      if (preference.status === 'fulfilled' && (preference.value === 'en' || preference.value === 'fa')) setLanguage(preference.value);
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
    document.title = t('appTitle');
  }, [language]);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  async function changeLanguage(value: string) {
    const selected = value === 'en' ? 'en' : 'fa';
    setLanguage(selected);
    try { await saveLanguage(selected); }
    catch { setNotice({ key: 'languageSaveError', error: true }); }
  }
  async function importFile(file?: File) {
    if (!file || importing) return;
    setImporting(true); setNotice(null);
    try {
      const { inspectPdf } = await import('./pdf');
      const { id, pageCount } = await inspectPdf(file);
      const existing = await getBook(id);
      if (existing) { setNotice({ key: 'duplicate' }); return; }
      const book: Book = {
        id, filename: file.name, title: file.name.replace(/\.pdf$/i, ''), pageCount, size: file.size,
        importedAt: Date.now(), instanceId: crypto.randomUUID(), lastOpenedAt: null,
        reading: { V: { pdf_page_index: 0, zoom_or_fit: 'width' }, K: { pdf_page_index: 0, offset: 0 }, F: { pdf_page_index: 0, offset: 0 }, boundary_revision: 0 },
      };
      await addBook(book, file);
      setBooks(current => [book, ...current]);
    } catch (error) {
      const key = error instanceof Error && 'key' in error ? (error as { key: MessageKey }).key : 'storageError';
      setNotice({ key, error: true });
    } finally { setImporting(false); if (picker.current) picker.current.value = ''; }
  }
  const commitView = useCallback(async (id: string, V: View) => {
    const updated = await saveView(id, V);
    setBooks(current => current.map(book => book.id === id ? updated : book));
  }, []);
  async function confirmRemove() {
    if (!deleteTarget || removing) return;
    setRemoving(true); setRemoveFailed(false);
    try {
      await removeBook(deleteTarget.id);
      setBooks(current => current.filter(book => book.id !== deleteTarget.id));
      setDeleteTarget(null); setNotice({ key: 'removed' });
    } catch { setRemoveFailed(true); }
    finally { setRemoving(false); }
  }

  const languageSelect = <select aria-label={t('language')} value={language} onChange={event => void changeLanguage(event.target.value)} className="language-select"><option value="fa" lang="fa">فارسی</option><option value="en" lang="en">English</option></select>;

  return <>
    <a className="skip-link" href="#main">{t('skipContent')}</a>
    <header className="site-header">
      <a className="brand" href="#" aria-label={t('library')} onClick={event => { event.preventDefault(); setActiveId(null); }}><span className="brand-mark"><BookIcon /></span><span dir="ltr">{t('brand')}</span></a>
      <span className="header-caption">{t('readingRoom')}</span>
      <div className="header-actions">{languageSelect}<button className="quiet-button" onClick={() => setSettings(true)}>{t('settings')}</button></div>
    </header>
    {offline && <div className="offline-banner" role="status">{t('offline')}</div>}
    {notice && <div className={`notice ${notice.error ? 'notice-error' : ''}`} role={notice.error ? 'alert' : 'status'}><span>{t(notice.key)}</span><button className="icon-button" aria-label={t('dismiss')} onClick={() => setNotice(null)}>×</button></div>}
    <input ref={picker} type="file" accept=".pdf,application/pdf" hidden onChange={event => void importFile(event.target.files?.[0])} />
    {activeBook ? <Suspense fallback={<main id="main" className="reader-loading" role="status">{t('loadingBook')}</main>}><Reader key={activeBook.id} book={activeBook} language={language} onBack={() => setActiveId(null)} onView={commitView} /></Suspense> : <main id="main" className="library-main" tabIndex={-1}>
      <section className="library-intro" aria-labelledby="library-heading">
        <div><p className="eyebrow">{t('library')}</p><h1 id="library-heading">{t('libraryHeading')}</h1><p className="intro-copy">{t('libraryIntro')}</p></div>
        <div className="import-action"><button className="primary-button" disabled={importing || loading} onClick={() => picker.current?.click()}><span aria-hidden="true">＋</span>{t(importing ? 'importing' : 'addPdf')}</button><span className="small muted">{t('fileHint')}</span></div>
      </section>
      <section className="shelf-section" aria-labelledby="shelf-heading" aria-busy={loading || importing}>
        <div className="section-heading"><h2 id="shelf-heading">{t('shelf')}</h2><span className="muted small">{t('bookCount', { count: number(books.length) })}</span></div>
        {loading ? <div className="empty-library" role="status">{t('loadingLibrary')}</div> : books.length === 0 ? <div className="empty-library"><div className="empty-icon"><BookIcon large /></div><h3>{t('emptyTitle')}</h3><p>{t('emptyBody')}</p><button className="text-button" disabled={importing} onClick={() => picker.current?.click()}>{t('addPdf')}</button></div> : <div className="book-grid">{books.map(book => <article className="book-card" key={book.id}>
          <div className="book-jacket" aria-hidden="true"><span>PDF</span><BookIcon large /><span className="jacket-line" /></div>
          <div className="book-info"><div className="book-meta"><span>{t('originalPdf')}</span><span>{t('pages', { count: number(book.pageCount) })}</span></div><h3><bdi dir="auto">{book.title}</bdi></h3><p className="filename small"><bdi dir="auto">{book.filename}</bdi></p><p className="book-position small">{book.lastOpenedAt ? t('lastPosition', { page: number(book.reading.V.pdf_page_index + 1) }) : t('firstPage')}</p><div className="book-actions"><button className="primary-button" onClick={() => { setNotice(null); setActiveId(book.id); }}>{t(book.lastOpenedAt ? 'continueReading' : 'openBook')}</button><button className="quiet-button" aria-label={t('removeBook', { name: book.filename })} onClick={() => { setRemoveFailed(false); setDeleteTarget(book); }}>{t('remove')}</button></div></div>
        </article>)}</div>}
        {importing && <p className="import-status" role="status">{t('importing')}</p>}
      </section>
      <footer className="library-footer"><span className="local-badge"><span aria-hidden="true">◇</span>{t('localBadge')}</span><p>{t('localNotice')}</p></footer>
    </main>}
    {settings && <Modal titleId="settings-heading" close={() => setSettings(false)}><div className="modal-heading"><h2 id="settings-heading">{t('settingsHeading')}</h2><button className="icon-button" aria-label={t('close')} onClick={() => setSettings(false)}>×</button></div><label className="setting-row"><span>{t('language')}</span>{languageSelect}</label><p className="muted">{t('languageHint')}</p><hr /><h3>{t('storageHeading')}</h3><p className="muted">{t('localNotice')}</p><p className="muted">{t('settingsPdf')}</p><button className="primary-button" onClick={() => setSettings(false)}>{t('close')}</button></Modal>}
    {deleteTarget && <Modal titleId="remove-heading" close={() => { if (!removing) setDeleteTarget(null); }}><h2 id="remove-heading">{t('removeHeading')}</h2><p className="delete-filename"><bdi dir="auto">{deleteTarget.filename}</bdi></p><p className="muted">{t('removeBody')}</p>{removeFailed && <p className="error-text" role="alert">{t('storageError')}</p>}<div className="modal-actions"><button className="quiet-button" autoFocus disabled={removing} onClick={() => setDeleteTarget(null)}>{t('cancel')}</button><button className="danger-button" disabled={removing} onClick={() => void confirmRemove()}>{t(removing ? 'removing' : 'confirmRemove')}</button></div></Modal>}
  </>;
}
