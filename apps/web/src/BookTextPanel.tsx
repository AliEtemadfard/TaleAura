import { Icon } from './Icons';
import { useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { sliceRaw } from './extraction';
import { useExtraction } from './useExtraction';
import { translator, type Language } from './i18n';
import type { Book } from './storage';
import type { Selection } from './companion';

export default function BookTextPanel({ pdf, book, pageIndex, language, showSource, askPassage, open, close }: {
  open: boolean; close: () => void; pdf: PDFDocumentProxy | null; book: Book; pageIndex: number; language: Language; showSource: (pageIndex: number) => void; askPassage: (selection: Selection) => void;
}) {
  const [mode, setMode] = useState<'raw' | 'normalized'>('normalized');
  const { manifest, page, issue, restart } = useExtraction(pdf, book, pageIndex);
  const t = translator(language);
  const number = (value: number) => new Intl.NumberFormat(language).format(value);
  const failed = manifest?.failedPages.includes(pageIndex);
  return <section id="book-text" className="book-text-panel" hidden={!open} aria-label={t('bookText')}>
    <div className="text-panel-heading"><h2>{t('bookText')}</h2><button className="icon-button" aria-label={t('close')} onClick={close}><Icon name="close" size={18} /></button></div>
    <div className="text-panel-body">
      <p className="small muted" role="status">{t(issue ? issue : manifest?.status === 'complete' ? 'textComplete' : manifest?.status === 'failed' ? 'textFailed' : manifest?.status === 'paused' ? 'textPaused' : 'textProcessing')}</p>
      {manifest && <progress aria-label={t('textProgressLabel')} value={manifest.completedPages.length} max={manifest.pageCount} />}
      <div className="text-panel-tools">
        <div className="text-mode" role="group" aria-label={t('textView')}>
          <button className={`quiet-button ${mode === 'raw' ? 'selected' : ''}`} aria-pressed={mode === 'raw'} onClick={() => setMode('raw')}>{t('rawText')}</button>
          <button className={`quiet-button ${mode === 'normalized' ? 'selected' : ''}`} aria-pressed={mode === 'normalized'} onClick={() => setMode('normalized')}>{t('normalizedText')}</button>
        </div>
        {(issue || manifest?.status === 'failed') && <button className="quiet-button" disabled={!pdf} onClick={() => restart('retry')}>{t('retryExtraction')}</button>}
        <button className="text-button" disabled={!pdf} onClick={() => restart('regenerate')}>{t('regenerateText')}</button>
      </div>
      <p className="small text-page-label">{t('textPage', { page: number(pageIndex + 1) })}{page?.printedPageLabel !== null && page?.printedPageLabel !== undefined ? <> · {t('printedLabel')} <bdi>{page.printedPageLabel}</bdi></> : null}</p>
      <div className="text-block-list">
        {page ? page.blocks.length && !page.warnings.includes('empty') ? page.blocks.map(block => <article className="text-block" key={block.id}>
          <p dir="auto" lang="fa">{mode === 'raw' ? sliceRaw(page, block) : block.normalizedText}</p>
          <button className="text-button small" aria-label={t('showTextSource', { page: number(block.pdfPageIndex + 1) })} onClick={() => showSource(block.pdfPageIndex)}>{t('showOriginalPage')}</button>
          <button className="text-button small" onClick={() => askPassage({ generationId: page.generationId, pdfPageIndex: block.pdfPageIndex, rawStart: block.rawStart, rawEnd: block.rawEnd })}>{t('chatAskPassage')}</button>
        </article>) : <p className="muted">{t('noPageText')}</p> : <p className={failed ? 'error-text' : 'muted'}>{t(failed ? 'textPageFailed' : 'textPagePending')}</p>}
      </div>
      {page?.warnings.includes('non-horizontal') && <p className="small error-text">{t('textLayoutWarning')}</p>}
      <details className="context-help"><summary>{t('textHelp')}</summary><p className="small muted">{t('textSourceNote')}</p></details>
    </div>
  </section>;
}
