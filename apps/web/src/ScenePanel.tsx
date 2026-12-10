import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { validIllustrationSize } from './cover';
import { translator, type Language, type MessageKey } from './i18n';
import { identityOf, comparePosition, type RequestIdentity } from './companion';
import { buildSceneRequest, cachedSceneVisit, eligibleScenes, sceneAllowed, sceneIdentityMatches, validateScenePlan, type SceneAsset, type SceneNotice, type SceneResult } from './scene';
import { claimScene, clearScenes, getCompanionSnapshot, getSceneState, releaseScene, saveSceneResult, subscribeCompanion, type Book } from './storage';

type State = NonNullable<Awaited<ReturnType<typeof getSceneState>>>;
type Usage = { provider: string; status: string; generatedToday: number; uncertainAttemptsToday: number; quota: { localRemainingImagesEstimate: number } | null };
const errors: MessageKey[] = ['sceneBoundary', 'sceneNoText', 'sceneInvalid', 'sceneStale', 'sceneUnavailable', 'chatStorageError', 'coverSetup', 'chatRateLimit', 'chatCredentials', 'chatGatewayDenied', 'chatProviderDenied', 'chatModelUnavailable', 'chatBusy', 'chatTimeout', 'gptSignInRequired', 'gptPermissionRequired', 'gptStorageError', 'codexModelUnavailable', 'codexReasoningUnavailable', 'codexCatalogUnavailable', 'codexMissing', 'codexUnavailable', 'codexImageUnavailable', 'codexChatGPTRequired'];
const errorKey = (v: string): MessageKey => errors.includes(v as MessageKey) ? v as MessageKey : 'sceneUnavailable';
function reportImage(traceId: string, event: 'decoded' | 'saved' | 'rendered' | 'discarded' | 'failed') {
  void fetch('/api/companion/image-outcome', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ traceId, event }) }).catch(() => {});
}

function ScenePicture({ asset, expand, expandLabel }: { asset: SceneAsset; expand?: () => void; expandLabel?: string }) {
  const [url, setUrl] = useState<{ image: Blob; url: string } | null>(null);
  useEffect(() => { const url = URL.createObjectURL(asset.image); setUrl({ image: asset.image, url }); return () => URL.revokeObjectURL(url); }, [asset.image]);
  const image = url?.image === asset.image ? <img src={url.url} alt={asset.label} onLoad={() => reportImage(asset.id, 'rendered')} /> : null;
  return expand ? <button className="scene-picture" onClick={expand} aria-label={expandLabel}>{image}<span className="scene-expand"><Icon name="fit" size={17} /></span></button> : <div className="scene-picture">{image}</div>;
}

export default function ScenePanel({ book, pageIndex, language, open, ready, close, openRange, showSource }: {
  book: Book; pageIndex: number; language: Language; open: boolean; ready: boolean; close: () => void; openRange: () => void; showSource: (page: number) => void;
}) {
  const t = translator(language), number = (n: number) => new Intl.NumberFormat(language).format(n);
  const [state, setState] = useState<State | null>(null), [usage, setUsage] = useState<Usage | null>(null);
  const [pending, setPending] = useState(false), [issue, setIssue] = useState<MessageKey | null>(null);
  type Selected = { identity: RequestIdentity; pageIndex: number; assetId: string; empty: boolean; reused: boolean;
    notice?: SceneNotice | 'checking' | 'previous_unverified' | 'cached' };
  const [selection, setSelection] = useState<Selected | null>(null);
  const [expanded, setExpanded] = useState(false), [clearPrompt, setClearPrompt] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null), panel = useRef<HTMLElement>(null);
  const flight = useRef<{ controller: AbortController; identity?: RequestIdentity; revision?: number; committing?: boolean; jobId: string } | null>(null);
  const live = useRef({ pageIndex, open, ready }); live.current = { pageIndex, open, ready };
  const alive = useRef(true), sequence = useRef(0);
  const identity = state ? identityOf(state.snapshot, pageIndex) : null;
  const eligible = state && identity ? eligibleScenes(state.library, identity) : null;
  const currentSelection = selection && identity && selection.pageIndex === pageIndex && sceneAllowed({ identity: selection.identity, pageIndex }, identity) ? selection : null;
  const asset = currentSelection ? eligible?.assets.find(a => a.id === currentSelection.assetId) : undefined;
  const permitted = !!identity && comparePosition(identity.contextBoundary!, { pdf_page_index: pageIndex, offset: 0 }) > 0;
  async function refresh() {
    const n = ++sequence.current;
    const value = await getSceneState(book, live.current.pageIndex);
    if (!alive.current || n !== sequence.current) return;
    setState(value ?? null);
    if (flight.current?.identity && (!value || !sceneIdentityMatches(flight.current.identity, identityOf(value.snapshot, live.current.pageIndex)) ||
      (!flight.current.committing && value.library.revision !== flight.current.revision))) flight.current.controller.abort();
  }
  async function refreshUsage() {
    try { const r = await fetch('/api/companion/image-usage', { cache: 'no-store' }); if (!r.ok) throw new Error(); const u = await r.json(); if (alive.current) setUsage(u); }
    catch { if (alive.current) setUsage(null); }
  }
  useEffect(() => {
    alive.current = true;
    const update = () => { void refresh().catch(() => { if (alive.current) { setState(null); setIssue('chatStorageError'); flight.current?.controller.abort(); } }); };
    update(); const unsubscribe = subscribeCompanion(update);
    return () => { alive.current = false; unsubscribe(); flight.current?.controller.abort(); };
  }, [book.id, book.instanceId]);
  useEffect(() => {
    flight.current?.controller.abort(); setPending(false); setIssue(null); setExpanded(false); setClearPrompt(false);
    if (open) { void refresh().catch(() => setIssue('chatStorageError')); void refreshUsage(); panel.current?.focus({ preventScroll: true }); }
  }, [pageIndex, open]);
  useEffect(() => {
    if (expanded && asset) dialog.current?.showModal();
    else dialog.current?.close();
  }, [expanded, asset?.id]);

  async function requestScene() {
    if (flight.current || !ready || !open) return;
    const job = { controller: new AbortController(), identity: undefined as RequestIdentity | undefined, revision: undefined as number | undefined, committing: false, jobId: crypto.randomUUID() };
    flight.current = job; setPending(true); setIssue(null); setSelection(null);
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let previousSelection: Selected | undefined;
    const check = () => { if (job.controller.signal.aborted || !alive.current || live.current.pageIndex !== pageIndex || !live.current.open) throw new Error('sceneStale'); };
    try {
      const [snapshot, latest] = await Promise.all([getCompanionSnapshot(book), getSceneState(book, pageIndex)]); check();
      if (!snapshot || !latest || snapshot.generationId !== latest.library.generationId) throw new Error('sceneStale');
      const request = buildSceneRequest(snapshot, latest.library, pageIndex, job.jobId); job.identity = request.identity; job.revision = request.libraryRevision;
      if (!sceneIdentityMatches(identityOf(latest.snapshot, pageIndex), request.identity)) throw new Error('sceneStale');
      const cached = cachedSceneVisit(latest.library, request);
      if (cached) {
        setState(latest); setSelection({ identity: request.identity, pageIndex, assetId: cached.assetId, empty: false, reused: false, notice: cached.notice || 'cached' }); return;
      }
      const previousId = request.previous.at(-1)?.id;
      if (previousId) {
        previousSelection = { identity: request.identity, pageIndex, assetId: previousId, empty: false, reused: false, notice: 'checking' };
        setState(latest); setSelection(previousSelection);
      }
      if (!await claimScene(book, request)) throw new Error('chatBusy'); check();
      deadline = setTimeout(() => job.controller.abort(), 185000);
      const response = await fetch('/api/companion/scene', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Taleaura-Debug-Id': job.jobId }, signal: job.controller.signal, body: JSON.stringify(request) });
      const result: SceneResult & { error?: string } = await response.json(); check();
      if (!response.ok) throw new Error(errorKey(result.error || 'sceneUnavailable'));
      const plan = validateScenePlan(result.plan, request);
      if (!sceneIdentityMatches(result.identity, request.identity) || result.jobId !== request.jobId || result.pageIndex !== pageIndex || result.libraryRevision !== request.libraryRevision) throw new Error('sceneInvalid');
      let image: Blob | undefined;
      if (plan.decision === 'generate') {
        if (!result.image || !['image/png', 'image/jpeg'].includes(result.image.mime) || typeof result.image.base64 !== 'string' || result.image.base64.length > 12000000) throw new Error('sceneInvalid');
        image = new Blob([Uint8Array.from(atob(result.image.base64), c => c.charCodeAt(0))], { type: result.image.mime });
        const bitmap = await createImageBitmap(image), valid = validIllustrationSize(bitmap.width, bitmap.height, result.model); bitmap.close(); check();
        if (!valid) throw new Error('sceneInvalid');
        reportImage(job.jobId, 'decoded');
      }
      const current = await getSceneState(book, pageIndex); check();
      if (!current || !sceneIdentityMatches(identityOf(current.snapshot, pageIndex), request.identity) || current.library.revision !== request.libraryRevision) throw new Error('sceneStale');
      job.committing = true;
      if (!await saveSceneResult(book, request, result, image)) throw new Error('sceneStale'); check();
      if (image) reportImage(job.jobId, 'saved');
      await refresh(); check();
      setSelection({ identity: request.identity, pageIndex, assetId: plan.decision === 'generate' ? job.jobId : plan.reuseId, empty: false, reused: plan.decision === 'reuse', notice: plan.notice });
    } catch (error) {
      reportImage(job.jobId, job.controller.signal.aborted || (error instanceof Error && error.message === 'sceneStale') ? 'discarded' : 'failed');
      if (alive.current && live.current.pageIndex === pageIndex && live.current.open) {
        if (previousSelection && !job.controller.signal.aborted && !(error instanceof Error && error.message === 'sceneStale')) setSelection({ ...previousSelection, notice: 'previous_unverified' });
        else setSelection(null);
        setIssue(job.controller.signal.aborted ? 'sceneStale' : errorKey(error instanceof Error ? error.message : 'sceneUnavailable'));
      }
    } finally {
      clearTimeout(deadline); await releaseScene(book, job.jobId).catch(() => {});
      if (flight.current === job) { flight.current = null; if (alive.current) setPending(false); }
      await refreshUsage();
    }
  }
  async function clear() {
    flight.current?.controller.abort(); setSelection(null); setExpanded(false); setClearPrompt(false);
    try { await clearScenes(book); await refresh(); } catch { setState(null); setIssue('chatStorageError'); }
  }
  return <section id="scene-panel" className="scene-panel" hidden={!open} aria-labelledby="scene-heading" ref={panel} tabIndex={-1} onKeyDown={e => { if (e.key === 'Escape' && !expanded) close(); }}>
    <header className="scene-header"><div className="scene-emblem"><Icon name="spark" size={25} /></div><div><span className="scene-kicker">{t('sceneKicker')}</span><h2 id="scene-heading">{t('sceneTitle')}</h2></div><button className="icon-button" onClick={close} aria-label={t('close')}><Icon name="close" /></button></header>
    <div className="scene-scroll">
      <div className="scene-page-label"><span className="scene-dot" />{t('textPage', { page: number(pageIndex + 1) })}</div>
      {asset ? <figure className="scene-figure"><ScenePicture asset={asset} expand={() => setExpanded(true)} expandLabel={t('sceneExpand')} /><figcaption><span className="scene-provenance">{t('sceneGenerated')}</span><h3 dir="auto">{asset.label}</h3>{currentSelection?.notice && <p className="scene-muted" role="status">{t(currentSelection.notice === 'unchanged' ? 'sceneReused' : currentSelection.notice === 'artistic' ? 'sceneArtistic' : currentSelection.notice === 'checking' ? 'sceneCheckingPrevious' : currentSelection.notice === 'cached' ? 'sceneCached' : 'scenePreviousUnverified')}</p>}</figcaption></figure> : <div className={`scene-empty ${pending ? 'scene-pending' : ''}`} aria-busy={pending}><div className="scene-window" aria-hidden="true"><div /><Icon name="spark" size={34} /></div><h3 role="status">{t(pending ? 'sceneWorking' : currentSelection?.empty ? 'sceneNone' : 'sceneInvitation')}</h3><p>{t(pending ? 'sceneWorkingHint' : 'sceneIntro')}</p></div>}
      {issue && <p className="scene-error" role="alert">{t(issue)}</p>}
      {!permitted && <div className="scene-boundary"><p>{t('sceneBoundary')}</p><button className="quiet-button" onClick={openRange}>{t('sceneOpenRange')}</button></div>}
      <div className="scene-main-action">{pending ? <button className="quiet-button" onClick={() => flight.current?.controller.abort()}><Icon name="stop" size={16} />{t('cancelAction')}</button> : <button className="primary-button" disabled={!ready || !permitted || !state || !navigator.onLine} onClick={() => void requestScene()}><Icon name="spark" size={18} />{t(asset ? 'sceneCheck' : 'sceneCreate')}</button>}</div>
      <p className="scene-fidelity">{t('sceneFidelity')}</p>
      {asset && <details className="scene-details"><summary>{t('sceneSources')}</summary><p>{t('sceneSampled')}</p><div className="scene-source-list">{[...new Set(asset.sources.map(s => s.pdfPageIndex))].sort((a, b) => a - b).map(p => <button className="text-button" key={p} onClick={() => showSource(p)}>{t('textPage', { page: number(p + 1) })}</button>)}</div></details>}
      <details className="scene-details"><summary>{t('sceneMemory', { count: number(eligible?.entities.length ?? 0) })}</summary><p>{t('sceneMemoryHint')}</p>{eligible?.entities.map(e => <div className="scene-entity" key={e.id}><bdi>{e.name}</bdi><p dir="ltr">{e.description}</p><button className="text-button" onClick={() => showSource(e.source.pdfPageIndex)}>{t('textPage', { page: number(e.source.pdfPageIndex + 1) })}</button></div>)}<button className="text-button" onClick={() => setClearPrompt(true)}>{t('sceneClear')}</button>{clearPrompt && <div><p>{t('sceneClearConfirm')}</p><button className="quiet-button" onClick={() => void clear()}>{t('confirmBoundary')}</button><button className="text-button" onClick={() => setClearPrompt(false)}>{t('cancelAction')}</button></div>}</details>
      <details className="scene-details"><summary>{t('imageUsage')}</summary>{usage?.status === 'enabled' ? <><p>{t('imageUsageToday', { count: number(usage.generatedToday) })}</p>{usage.quota && <p>{t('imageUsageRemaining', { count: number(usage.quota.localRemainingImagesEstimate) })}</p>}{usage.uncertainAttemptsToday > 0 && <p>{t('imageUsageUnknown', { count: number(usage.uncertainAttemptsToday) })}</p>}</> : <p>{t('imageUsageUnavailable')}</p>}<p>{t(usage?.provider === 'codex' ? 'codexUsageHelp' : 'imageUsageCaveat')}</p><a href={usage?.provider === 'codex' ? 'https://chatgpt.com/settings/usage' : 'https://dash.cloudflare.com/'} target="_blank" rel="noreferrer">{t(usage?.provider === 'codex' ? 'gptManageUsage' : 'imageUsageDashboard')}</a><button className="text-button" onClick={() => void refreshUsage()}>{t('retry')}</button></details>
      <details className="scene-details"><summary>{t('scenePrivacyTitle')}</summary><p>{t('scenePrivacy')}</p></details>
    </div>
    {asset && <dialog ref={dialog} className="scene-dialog" aria-label={t('sceneTitle')} onCancel={() => setExpanded(false)} onClick={e => { if (e.target === e.currentTarget) setExpanded(false); }}><button autoFocus className="icon-button" aria-label={t('close')} onClick={() => setExpanded(false)}><Icon name="close" /></button><ScenePicture asset={asset} /><p>{t('sceneGenerated')} · <bdi>{asset.label}</bdi></p></dialog>}
  </section>;
}
