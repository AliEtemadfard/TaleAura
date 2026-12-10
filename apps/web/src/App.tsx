import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icons';
import { translator, type Language, type MessageKey } from './i18n';
import { addBook, getBook, getLanguage, listBooks, removeBook, requestCover, saveLanguage, saveView, type Book, type View } from './storage';
import { useCovers, coverErrorKey, reportCoverDebug } from './useCovers';
import type { CoverRecord } from './cover';
import AISettings from './AISettings';
import AIUsage from './AIUsage';

const Reader = lazy(() => import('./Reader'));
type Notice = { key: MessageKey; error?: boolean };

function BookCover({ book, cover, small = false }: { book: Book; cover?: CoverRecord; small?: boolean }) {
  const [url, setUrl] = useState<{ image: Blob; url: string } | null>(null);
  const image = cover?.status === 'ready' ? cover.image : undefined;
  useEffect(() => {
    if (!image) { setUrl(null); return; }
    const value = URL.createObjectURL(image); setUrl({ image, url: value });
    return () => URL.revokeObjectURL(value);
  }, [image]);
  const tone = [...book.id.slice(0, 12)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 5;
  return <div className={`book-cover cover-tone-${tone} ${small ? 'cover-small' : ''} ${image ? 'cover-generated' : ''}`} aria-hidden="true">
    {image && url?.image === image && <img className="cover-image" src={url.url} alt="" onLoad={event => cover && reportCoverDebug(cover.jobId, 'client.cover_rendered', { mime: image.type, width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />}
    <span className="cover-format">PDF <span>·</span> TaleAura</span>
    {!image && <div className="cover-ornament"><span /><Icon name="book" size={34} /><span /></div>}
    <bdi dir="auto" className="cover-title">{book.title}</bdi><span className="cover-rule" />
  </div>;
}

function Modal({ titleId, close, children }: { titleId: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => { dialog.close(); }; }, []);
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close(); }} className="modal">{children}</dialog>;
}

export default function App() {
  const [language, setLanguage] = useState<Language>('fa');
  const [books, setBooks] = useState<Book[]>([]);
  const { covers, refresh: refreshCovers } = useCovers(books);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recent');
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

  const resumeBook = [...books].filter(book => book.lastOpenedAt).sort((a, b) => b.lastOpenedAt! - a.lastOpenedAt!)[0];
  const filteredBooks = books.filter(book => `${book.title} ${book.filename}`.normalize('NFKC').toLocaleLowerCase(language).includes(query.trim().normalize('NFKC').toLocaleLowerCase(language)))
    .sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title, language) : b.importedAt - a.importedAt);
  function openBook(id: string) { setNotice(null); setActiveId(id); }
  async function changeCover(book: Book, cancel = false) {
    try { await requestCover(book, cancel); await refreshCovers(); }
    catch { setNotice({ key: 'storageError', error: true }); }
  }
  const languageSelect = <select aria-label={t('language')} value={language} onChange={event => void changeLanguage(event.target.value)} className="language-select"><option value="fa" lang="fa">فارسی</option><option value="en" lang="en">English</option></select>;

  return <>
    <a className="skip-link" href="#main">{t('skipContent')}</a>
    <header className={`site-header ${activeBook ? 'header-reading' : ''}`}>
      <a className="brand" href="#" aria-label={t('library')} onClick={event => { event.preventDefault(); setActiveId(null); }}><span className="brand-mark"><Icon name="book" size={25} /></span><span dir="ltr">{t('brand')}<span className="brand-dot">.</span></span></a>
      <span className="header-caption">{t('readingRoom')}</span>
      <div className="header-actions">{languageSelect}<button className="icon-button" title={t('settings')} aria-label={t('settings')} onClick={() => setSettings(true)}><Icon name="settings" /></button></div>
    </header>
    {offline && <div className="offline-banner" role="status">{t('offline')}</div>}
    {notice && <div className={`notice ${notice.error ? 'notice-error' : ''}`} role={notice.error ? 'alert' : 'status'}><span>{t(notice.key)}</span><button className="icon-button" aria-label={t('dismiss')} onClick={() => setNotice(null)}><Icon name="close" /></button></div>}
    <input ref={picker} type="file" accept=".pdf,application/pdf" hidden onChange={event => void importFile(event.target.files?.[0])} />
    {activeBook ? <Suspense fallback={<main id="main" className="reader-loading" role="status">{t('loadingBook')}</main>}><Reader key={activeBook.id} book={activeBook} language={language} onBack={() => setActiveId(null)} onView={commitView} /></Suspense> : <main id="main" className="library-main" tabIndex={-1}>
      <section className="library-intro" aria-labelledby="library-heading">
        <div><p className="eyebrow"><span className="tiny-line" />{t('library')}</p><h1 id="library-heading">{t('libraryHeading')}</h1></div>
        <button className="primary-button add-book-button" title={t('fileHint')} disabled={importing || loading} onClick={() => picker.current?.click()}><Icon name="plus" />{t(importing ? 'importing' : 'addPdf')}</button>
      </section>
      <AIUsage language={language} />
      {resumeBook && !query && <section className="resume-card" aria-labelledby="resume-heading">
        <div className="resume-copy"><span className="eyebrow">{t('recentlyOpened')}</span><h2 id="resume-heading"><bdi dir="auto">{resumeBook.title}</bdi></h2><p>{t('readingPosition', { page: number(resumeBook.reading.V.pdf_page_index + 1), total: number(resumeBook.pageCount) })}</p><button className="primary-button" onClick={() => openBook(resumeBook.id)}>{t('continueReading')}<Icon name={language === 'fa' ? 'left' : 'right'} size={18} /></button></div>
        <div className="resume-art"><BookCover book={resumeBook} cover={covers.find(c => c.documentId === resumeBook.id)} small /></div>
      </section>}
      <section className="shelf-section" aria-labelledby="shelf-heading" aria-busy={loading || importing}>
        <div className="shelf-toolbar"><div className="section-heading"><h2 id="shelf-heading">{t('allBooks')}</h2><span className="count-badge">{number(books.length)}</span></div>
          {books.length > 0 && <div className="library-filters"><label className="search-box"><Icon name="search" size={18} /><input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={t('librarySearch')} placeholder={t('librarySearch')} /></label><select aria-label={t('sortBooks')} value={sort} onChange={event => setSort(event.target.value)}><option value="recent">{t('recentlyAdded')}</option><option value="title">{t('sortTitle')}</option></select></div>}
        </div>
        {loading ? <div className="empty-library" role="status">{t('loadingLibrary')}</div> : books.length === 0 ? <div className="empty-library"><div className="empty-illustration" aria-hidden="true"><div /><Icon name="book" size={62} /><div /></div><h3>{t('emptyTitle')}</h3><button className="primary-button" disabled={importing} onClick={() => picker.current?.click()}><Icon name="plus" />{t('addPdf')}</button></div> : filteredBooks.length === 0 ? <div className="empty-library"><Icon name="search" size={36} /><p>{t('noBooksFound')}</p><button className="text-button" onClick={() => setQuery('')}>{t('clearSearch')}</button></div> : <div className="book-grid">{filteredBooks.map(book => {
          const percent = book.lastOpenedAt ? Math.round((book.reading.V.pdf_page_index + 1) / book.pageCount * 100) : 0;
          const cover = covers.find(c => c.documentId === book.id && c.instanceId === book.instanceId);
          const coverBusy = cover?.status === 'queued' || cover?.status === 'working';
          return <article className="book-card" key={book.id}>
            <div className="cover-wrap"><button className="cover-button" aria-label={`${t(book.lastOpenedAt ? 'continueReading' : 'openBook')}: ${book.title}`} onClick={() => openBook(book.id)}><BookCover book={book} cover={cover} /></button><button className="book-remove icon-button" title={t('remove')} aria-label={t('removeBook', { name: book.filename })} onClick={() => { setRemoveFailed(false); setDeleteTarget(book); }}><Icon name="trash" size={17} /></button></div>
            <div className="book-info"><h3><button className="book-title-button" onClick={() => openBook(book.id)}><bdi dir="auto">{book.title}</bdi></button></h3><div className="book-meta"><span>{t('pages', { count: number(book.pageCount) })}</span><span>{book.lastOpenedAt ? t('textPage', { page: number(book.reading.V.pdf_page_index + 1) }) : t('firstPage')}</span></div><div className="view-progress" role="meter" aria-label={t('viewProgress', { percent: number(percent) })} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></div></div>
            <div className="cover-controls" aria-live="polite">
              {coverBusy ? <><span>{t('coverWorking')}</span><button className="text-button" onClick={() => void changeCover(book, true)}>{t('cancelAction')}</button></> : cover?.status === 'ready' ? <details><summary>{t('coverGenerated')}</summary><p>{t('coverSpoiler')}</p><p>{t('coverCoverage', { supplied: number(cover.coverage?.suppliedPages ?? 0), total: number(book.pageCount) })}</p>{cover.coverage && cover.coverage.suppliedCharacters < cover.coverage.availableCharacters && <p>{t('coverSampled')}</p>}<button className="text-button" onClick={() => void changeCover(book)}>{t('coverRegenerate')}</button></details> : <>{cover?.status === 'error' && <p className="error-text">{t(coverErrorKey(cover.error))}</p>}<button className="text-button" disabled={offline} onClick={() => void changeCover(book)}>{t('coverCreate')}</button></>}
            </div>
          </article>;
        })}</div>}
        {importing && <p className="import-status" role="status">{t('importing')}</p>}
      </section>
      <footer className="library-footer"><span className="local-badge"><Icon name="check" size={16} />{t('localBadge')}</span><details className="library-help"><summary>{t('libraryHelp')}</summary><p>{t('importHelp')}</p><p>{t('localNotice')}</p><p>{t('coverPrivacy')}</p></details></footer>
    </main>}
    {settings && <Modal titleId="settings-heading" close={() => setSettings(false)}><div className="modal-heading"><h2 id="settings-heading">{t('settingsHeading')}</h2><button className="icon-button" aria-label={t('close')} onClick={() => setSettings(false)}>×</button></div><label className="setting-row"><span>{t('language')}</span>{languageSelect}</label><p className="muted">{t('languageHint')}</p><hr /><AISettings language={language} /><hr /><h3>{t('storageHeading')}</h3><p className="muted">{t('localNotice')}</p><p className="muted">{t('settingsPdf')}</p><button className="primary-button" onClick={() => setSettings(false)}>{t('close')}</button></Modal>}
    {deleteTarget && <Modal titleId="remove-heading" close={() => { if (!removing) setDeleteTarget(null); }}><h2 id="remove-heading">{t('removeHeading')}</h2><p className="delete-filename"><bdi dir="auto">{deleteTarget.filename}</bdi></p><p className="muted">{t('removeBody')}</p>{removeFailed && <p className="error-text" role="alert">{t('storageError')}</p>}<div className="modal-actions"><button className="quiet-button" autoFocus disabled={removing} onClick={() => setDeleteTarget(null)}>{t('cancel')}</button><button className="danger-button" disabled={removing} onClick={() => void confirmRemove()}>{t(removing ? 'removing' : 'confirmRemove')}</button></div></Modal>}
  </>;
}
