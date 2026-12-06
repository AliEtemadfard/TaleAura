import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';
import { parsePage, translator, type Language, type MessageKey } from './i18n';
import { getPdf, type Book, type View, type Zoom } from './storage';
import { loadPdf, ReaderError } from './pdf';
import BookTextPanel from './BookTextPanel';
import CompanionPanel from './CompanionPanel';
import ScenePanel from './ScenePanel';
import { Icon } from './Icons';
import type { Selection } from './companion';

export default function Reader({ book, language, onBack, onView }: {
  book: Book; language: Language; onBack: () => void; onView: (id: string, view: View) => Promise<void>;
}) {
  const t = translator(language);
  const number = (value: number) => new Intl.NumberFormat(language).format(value);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(Math.min(book.pageCount - 1, Math.max(0, book.reading.V.pdf_page_index)));
  const [zoom, setZoom] = useState<Zoom>(book.reading.V.zoom_or_fit);
  const [pageInput, setPageInput] = useState(String(page + 1));
  const [rangeError, setRangeError] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [rendering, setRendering] = useState(true);
  const [canvasPage, setCanvasPage] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'saveError' | null>(null);
  const [retry, setRetry] = useState(0);
  const [width, setWidth] = useState(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const saveSequence = useRef(0);
  const aliveRef = useRef(true);
  const lastRenderedView = useRef<View | null>(null);
  const renderedScale = useRef(1);
  const [companionOpen, setCompanionOpen] = useState(false);
  const [sceneOpen, setSceneOpen] = useState(false);
  const sceneButton = useRef<HTMLButtonElement>(null);
  const [textOpen, setTextOpen] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const textButtonRef = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  function showSource(sourcePage: number) {
    setPage(sourcePage); viewportRef.current?.focus();
    viewportRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  useEffect(() => { aliveRef.current = true; headingRef.current?.focus(); return () => { aliveRef.current = false; }; }, []);
  useEffect(() => { setPageInput(String(page + 1)); setRangeError(false); viewportRef.current?.scrollTo(0, 0); }, [page]);
  useEffect(() => {
    const observer = new ResizeObserver(entries => setWidth(Math.floor(entries[0].contentRect.width)));
    if (viewportRef.current) observer.observe(viewportRef.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let alive = true;
    let task: PDFDocumentLoadingTask | undefined;
    setPdf(null); setError(null); setRendering(true);
    void (async () => {
      const blob = await getPdf(book.id);
      if (!blob) throw new ReaderError('missingPdf');
      const buffer = await blob.arrayBuffer();
      if (!alive) return;
      const loading = loadPdf(buffer); task = loading.task;
      const loaded = await loading.promise;
      if (alive) setPdf(loaded);
    })().catch(error => {
      if (alive) { setError(error instanceof ReaderError ? error.key : 'storageError'); setRendering(false); }
    });
    return () => { alive = false; void task?.destroy().catch(() => {}); };
  }, [book.id, retry]);

  async function persist(view: View) {
    const sequence = ++saveSequence.current;
    setSaveState('saving');
    try {
      await onView(book.id, view);
      if (aliveRef.current && sequence === saveSequence.current) setSaveState('saved');
    } catch {
      if (aliveRef.current && sequence === saveSequence.current) setSaveState('saveError');
    }
  }

  useEffect(() => {
    if (!pdf || width <= 0) return;
    let alive = true;
    let renderTask: RenderTask | undefined;
    setRendering(true); setError(null);
    // Keep the current page readable during a same-page resize/zoom. A page
    // change must remove the old page immediately, so it cannot be mislabeled.
    if (mountRef.current?.querySelector('canvas')?.dataset.pdfPage !== String(page + 1)) {
      mountRef.current?.replaceChildren(); setCanvasPage(null);
    }
    void (async () => {
      const pdfPage = await pdf.getPage(page + 1);
      if (!alive) return;
      const unscaled = pdfPage.getViewport({ scale: 1 });
      const scale = zoom === 'width' ? Math.min(Math.min(width, 900) / unscaled.width, 2.5) : zoom;
      const viewport = pdfPage.getViewport({ scale });
      // Bound backing pixels on high-DPI phones/large PDFs; original aspect ratio stays intact.
      const outputScale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8_000_000 / (viewport.width * viewport.height)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width * outputScale));
      canvas.height = Math.max(1, Math.floor(viewport.height * outputScale));
      canvas.style.width = `${viewport.width}px`; canvas.style.height = `${viewport.height}px`;
      canvas.setAttribute('role', 'img');
      // Accessible name is updated separately on language change, without rerendering the PDF.
      canvas.dataset.pdfPage = String(page + 1);
      renderTask = pdfPage.render({ canvas, viewport, transform: [outputScale, 0, 0, outputScale, 0, 0] });
      await renderTask.promise;
      if (!alive) return;
      const previousCanvas = mountRef.current?.querySelector('canvas');
      const container = viewportRef.current;
      const preserveAnchor = previousCanvas?.dataset.pdfPage === String(page + 1) && container;
      // Capture immediately before swapping so scrolling during rendering is
      // respected. Ratios preserve the same original-page point after scaling.
      const anchorY = preserveAnchor ? container.scrollTop / Math.max(1, previousCanvas.offsetHeight) : 0;
      const anchorX = preserveAnchor ? container.scrollLeft / Math.max(1, previousCanvas.offsetWidth) : 0;
      mountRef.current?.replaceChildren(canvas);
      if (preserveAnchor) container.scrollTo({ top: anchorY * viewport.height, left: anchorX * viewport.width, behavior: 'instant' });
      renderedScale.current = scale;
      pdfPage.cleanup();
      setCanvasPage(page); setRendering(false);
      const view: View = { pdf_page_index: page, zoom_or_fit: zoom };
      lastRenderedView.current = view;
      void persist(view);
    })().catch(error => {
      if (alive && error?.name !== 'RenderingCancelledException') { setError('renderError'); setRendering(false); }
    });
    return () => { alive = false; renderTask?.cancel(); };
  }, [pdf, page, zoom, width]);

  useEffect(() => {
    mountRef.current?.querySelector('canvas')?.setAttribute('aria-label', t('pageCanvas', { page: number(page + 1), total: number(book.pageCount) }));
  }, [language, rendering, page, book.pageCount]);

  function goToPage(event: React.FormEvent) {
    event.preventDefault();
    const entered = parsePage(pageInput);
    if (!Number.isSafeInteger(entered) || entered < 1 || entered > book.pageCount) { setRangeError(true); return; }
    setRangeError(false); setPage(entered - 1);
  }
  function adjustZoom(delta: number) {
    const base = zoom === 'width' ? renderedScale.current : zoom;
    setZoom(Math.min(2.5, Math.max(0.1, Math.round(base * (delta > 0 ? 1.2 : 0.8) * 100) / 100)));
  }

  function closeCompanion() {
    setCompanionOpen(false);
    requestAnimationFrame(() => {
      launcherRef.current?.focus({ preventScroll: true });
      launcherRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  }
  function askPassage(selected: Selection) {
    setSelection(selected); setSceneOpen(false); setCompanionOpen(true); setTextOpen(false);
  }

  return <main id="main" className={`reader-main ${companionOpen || sceneOpen ? 'with-companion' : ''} ${sceneOpen ? 'with-scene' : ''}`} tabIndex={-1}>
    <div className="reader-heading">
      <button className="icon-button" title={t('returnLibrary')} aria-label={t('returnLibrary')} onClick={onBack}><Icon name={language === 'fa' ? 'right' : 'left'} /></button>
      <div className="reader-title"><h1 ref={headingRef} tabIndex={-1}><bdi dir="auto">{book.title}</bdi></h1><span className="small muted">{t('originalPdf')}<span className="title-separator">·</span><span className={`save-status ${saveState === 'saveError' ? 'error-text' : ''}`} role="status" title={saveState ? t(saveState) : undefined}>{saveState === 'saved' ? <><Icon name="check" size={13} />{t('savedShort')}</> : saveState ? t(saveState) : ''}</span></span></div>
      <div className="reader-actions">
        <button ref={sceneButton} className={`quiet-button scene-launcher ${sceneOpen ? 'selected' : ''}`} aria-expanded={sceneOpen} aria-controls="scene-panel" onClick={() => { setSceneOpen(!sceneOpen); setCompanionOpen(false); }}><Icon name="spark" size={18} /><span>{t('sceneTitle')}</span></button>
        <button ref={textButtonRef} className={`icon-button ${textOpen ? 'selected' : ''}`} aria-label={t('bookText')} title={t('readerTextHelp')} aria-expanded={textOpen} aria-controls="book-text" onClick={() => setTextOpen(!textOpen)}><Icon name="text" /></button>
        <details className="display-menu"><summary className="icon-button" aria-label={t('readerTools')} title={t('readerTools')}><Icon name="settings" /></summary><div className="zoom-controls"><button className={`quiet-button ${zoom === 'width' ? 'selected' : ''}`} aria-pressed={zoom === 'width'} onClick={() => setZoom('width')}><Icon name="fit" size={18} />{t('fitWidth')}</button><button className="icon-button" aria-label={t('zoomOut')} title={t('zoomOut')} disabled={rendering || !!error || (zoom === 'width' ? renderedScale.current : zoom) <= 0.1} onClick={() => adjustZoom(-0.2)}>-</button><button className="icon-button" aria-label={t('zoomIn')} title={t('zoomIn')} disabled={rendering || !!error || (zoom === 'width' ? renderedScale.current : zoom) >= 2.5} onClick={() => adjustZoom(0.2)}>+</button><p className="small muted">{t('settingsPdf')}</p></div></details>
      </div>
    </div>
    {saveState === 'saveError' && <div className="save-recovery"><button className="text-button" onClick={() => { if (lastRenderedView.current) void persist(lastRenderedView.current); }}>{t('retrySave')}</button></div>}
    <div className="reader-workspace">
      <div className="reading-column">
        <div className="pdf-viewport" ref={viewportRef} aria-busy={rendering} aria-label={t('reader')} tabIndex={0}>
          {rendering && canvasPage !== page && <p className="page-message" dir={language === 'fa' ? 'rtl' : 'ltr'} role="status">{t(pdf ? 'pageLoading' : 'loadingBook')}</p>}
          {error && <div className="page-message error-panel" dir={language === 'fa' ? 'rtl' : 'ltr'} role="alert"><p>{t(error)}</p><button className="primary-button" onClick={() => setRetry(current => current + 1)}>{t('retry')}</button></div>}
          <div className="page-mount" ref={mountRef} />
        </div>
        <BookTextPanel pdf={pdf} book={book} pageIndex={page} language={language} showSource={showSource} askPassage={askPassage} open={textOpen} close={() => { setTextOpen(false); textButtonRef.current?.focus({ preventScroll: true }); }} />
        <div className="reader-bottom-bar">
          <nav className="page-navigation" aria-label={t('reader')}>
            <button className="icon-button" title={t('previous')} aria-label={t('previous')} disabled={page === 0} onClick={() => setPage(current => current - 1)}><Icon name={language === 'fa' ? 'right' : 'left'} size={18} /></button>
            <form onSubmit={goToPage} className="page-form"><label className="visually-hidden" htmlFor="page-input">{t('pageNumber')}</label><input id="page-input" type="text" inputMode="numeric" dir="ltr" value={pageInput} onChange={event => setPageInput(event.target.value)} aria-invalid={rangeError} aria-describedby={rangeError ? 'page-error' : undefined} /><span className="page-total">{t('pageOf', { total: number(book.pageCount) })}</span><button className="page-go" type="submit">{t('go')}</button></form>
            <button className="icon-button" title={t('next')} aria-label={t('next')} disabled={page >= book.pageCount - 1} onClick={() => setPage(current => current + 1)}><Icon name={language === 'fa' ? 'left' : 'right'} size={18} /></button>
          </nav>
          <button ref={launcherRef} className={`companion-launcher ${companionOpen ? 'launcher-active' : ''}`} aria-label={t(companionOpen ? 'closeCompanion' : 'openCompanion')} title={t('openCompanion')} aria-expanded={companionOpen} aria-controls="companion-panel" onClick={() => { setSceneOpen(false); companionOpen ? closeCompanion() : setCompanionOpen(true); }}><span className="companion-orb"><Icon name="spark" size={22} /></span><span>{t('companion')}</span></button>
        </div>
        {rangeError && <p id="page-error" className="error-text page-error" role="alert">{t('pageRangeError', { total: number(book.pageCount) })}</p>}
      </div>
      <CompanionPanel book={book} pageIndex={page} language={language} selection={selection} removeSelection={() => setSelection(null)} showSource={showSource} open={companionOpen} close={closeCompanion} />
      <ScenePanel book={book} pageIndex={page} language={language} open={sceneOpen} ready={canvasPage === page && !rendering && !error} close={() => { setSceneOpen(false); sceneButton.current?.focus(); }} openRange={() => { setSceneOpen(false); setCompanionOpen(true); }} showSource={showSource} />
    </div>
    <span className="visually-hidden" role="status">{!rendering && !error ? t('pageReady', { page: number(page + 1) }) : ''}</span>
  </main>;
}
