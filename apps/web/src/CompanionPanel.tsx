import { useEffect, useRef, useState } from 'react';
import { askCompanion, buildRequest, companionBoundary, comparePosition, CompanionError, identityOf, memoryAllowed, passageAllowed, prefixPassages, sameRequest, turnAllowed, type Mode, type Passage, type Selection, type Snapshot, type Turn } from './companion';
import { clearConversation, getBook, getChatState, getCompanionSnapshot, saveChatTurn, setBoundary, subscribeCompanion, type Book } from './storage';
import { answerValidationMessage, parsePage, translator, type Language, type MessageKey } from './i18n';

const errorKeys = new Set<MessageKey>(['chatSetup', 'chatUnavailable', 'chatBusy', 'chatTimeout', 'chatInvalidAnswer', 'chatInvalidRequest', 'chatStale', 'chatSelectionOutside', 'chatNoText', 'chatQuestionLimit', 'chatBoundaryError', 'chatStorageError', 'chatRateLimit', 'chatCredentials', 'chatProviderDenied', 'chatModelUnavailable', 'chatGatewayDenied']);
export default function CompanionPanel({ book, pageIndex, language, selection, removeSelection, showSource }: {
  book: Book; pageIndex: number; language: Language; selection: Selection | null; removeSelection: () => void; showSource: (page: number) => void;
}) {
  const t = translator(language), fa = translator('fa');
  const number = (n: number) => new Intl.NumberFormat(language).format(n);
  const [state, setState] = useState<Snapshot | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [provider, setProvider] = useState<'nvidia' | 'openrouter' | 'ollama'>('nvidia');
  const [debugLog, setDebugLog] = useState<'off' | 'enabled' | 'unavailable'>('off');
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState<MessageKey | null>(null);
  const [failed, setFailed] = useState<{ question: string; mode: Mode; selection?: Selection } | null>(null);
  const [boundaryForm, setBoundaryForm] = useState<'confirm' | 'correct' | null>(null);
  const [boundaryInput, setBoundaryInput] = useState('0');
  const [boundaryPending, setBoundaryPending] = useState(false);
  const [boundaryBlocked, setBoundaryBlocked] = useState(false);
  const [clearPrompt, setClearPrompt] = useState(false);
  const [clearing, setClearing] = useState(false);
  const alive = useRef(true), refreshSequence = useRef(0);
  const inFlight = useRef<AbortController | null>(null);
  const boundaryAttempt = useRef<{ target: number; correction: boolean } | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const historyRef = useRef<HTMLDivElement>(null), issueRef = useRef<HTMLParagraphElement>(null), pendingRef = useRef<HTMLParagraphElement>(null);
  const lastDebugId = useRef<string | null>(null), renderedDebug = useRef(new Map<string, string>());
  const identity = state ? identityOf(state, pageIndex) : null;
  const currentIdentity = useRef(identity); currentIdentity.current = identity;
  const currentBook = state?.book ?? book;
  const attemptedK = boundaryAttempt.current ? { pdf_page_index: boundaryAttempt.current.target, offset: 0 } : null;
  const K = boundaryBlocked && attemptedK && comparePosition(attemptedK, currentBook.reading.K) < 0 ? attemptedK : currentBook.reading.K;
  const hasBoundary = K.pdf_page_index > 0 || K.offset > 0;
  const selectedAllowed = !!(selection && state && selection.generationId === state.generationId && passageAllowed(selection, companionBoundary(K, pageIndex)));

  function reportDebug(traceId: string, event: string, data: unknown) {
    if (debugLog !== 'enabled') return;
    // Logging is best effort and never blocks an answer, persistence or reading.
    void fetch('/api/companion/debug', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ traceId, event, data }) }).then(response => {
      if (response.status === 503 && alive.current) setDebugLog('unavailable');
    }).catch(() => {});
  }
  function reportRendered() {
    if (debugLog !== 'enabled') return;
    const report = (traceId: string, kind: string, text: string) => {
      const key = `${traceId}:${kind}`, fingerprint = `${language}:${text}`;
      if (renderedDebug.current.get(key) === fingerprint) return;
      renderedDebug.current.set(key, fingerprint);
      if (renderedDebug.current.size > 150) renderedDebug.current.delete(renderedDebug.current.keys().next().value!);
      reportDebug(traceId, 'ui.rendered', { kind, uiLanguage: language, text, observation: 'client DOM text after React commit; not a screenshot' });
    };
    for (const node of historyRef.current?.querySelectorAll<HTMLElement>('[data-debug-turn]') ?? []) {
      if (node.dataset.debugTurn) report(node.dataset.debugTurn, 'answer', node.innerText);
    }
    if (lastDebugId.current && issueRef.current) report(lastDebugId.current, 'error', issueRef.current.innerText);
    if (lastDebugId.current && pendingRef.current) report(lastDebugId.current, 'pending', pendingRef.current.innerText);
  }
  useEffect(reportRendered, [state, issue, pending, language, debugLog, boundaryBlocked, clearing]);

  async function refresh() {
    const sequence = ++refreshSequence.current;
    try {
      const next = await getChatState(book);
      if (alive.current && sequence === refreshSequence.current) setState(next ?? null);
      return true;
    } catch { if (alive.current) setIssue('chatStorageError'); return false; }
  }
  async function checkConfiguration() {
    try {
      const response = await fetch('/api/companion/status', { cache: 'no-store' });
      const data = await response.json();
      if (alive.current) { setConfigured(response.ok && data.configured === true); setProvider(data.provider === 'ollama' ? 'ollama' : data.provider === 'openrouter' ? 'openrouter' : 'nvidia'); setDebugLog(data.debugLog === 'enabled' ? 'enabled' : data.debugLog === 'unavailable' ? 'unavailable' : 'off'); }
    } catch { if (alive.current) setConfigured(false); }
  }
  useEffect(() => {
    alive.current = true;
    void refresh(); void checkConfiguration();
    const unsubscribe = subscribeCompanion(() => void refresh());
    return () => { alive.current = false; unsubscribe(); inFlight.current?.abort(); };
  }, [book.id, book.instanceId]);
  const identityKey = identity ? JSON.stringify(identity) : '';
  useEffect(() => {
    if (inFlight.current) {
      inFlight.current.abort(); inFlight.current = null;
      setPending(false); setFailed(null); setIssue('chatStale');
    }
  }, [identityKey, pageIndex]);

  async function changeBoundary() {
    if (boundaryPending) return;
    const target = boundaryForm === 'confirm' ? pageIndex + 1 : parsePage(boundaryInput);
    if (!Number.isSafeInteger(target) || target < 0 || target > currentBook.pageCount || (boundaryForm === 'correct' && target > currentBook.reading.K.pdf_page_index)) { setIssue('chatBoundaryError'); return; }
    boundaryAttempt.current = { target, correction: boundaryForm === 'correct' };
    // Hide derived text immediately; a failed write leaves assistance gated.
    setBoundaryBlocked(true); setBoundaryPending(true); setIssue(null); setFailed(null);
    inFlight.current?.abort(); inFlight.current = null; setPending(false);
    try {
      const updated = await setBoundary(currentBook, target, boundaryForm === 'correct');
      if (!updated) throw new Error('conflict');
      if (!await refresh()) throw new Error('storage');
      if (alive.current) { setBoundaryBlocked(false); setBoundaryForm(null); removeSelection(); }
    } catch { if (alive.current) setIssue('chatBoundaryError'); }
    finally { if (alive.current) setBoundaryPending(false); }
  }

  async function retryBoundary() {
    if (boundaryPending || !boundaryAttempt.current) return;
    setBoundaryPending(true);
    try {
      const latest = await getBook(book.id);
      if (!latest || latest.instanceId !== book.instanceId) throw new Error('stale');
      const target = { pdf_page_index: boundaryAttempt.current.target, offset: 0 };
      // An explicit retry may only lower the latest durable K. It never merges
      // a conflict by choosing a larger boundary or repeats a failed extension.
      if (comparePosition(latest.reading.K, target) > 0 && !await setBoundary(latest, target.pdf_page_index, true)) throw new Error('conflict');
      if (!await refresh()) throw new Error('storage');
      if (alive.current) { setBoundaryBlocked(false); setBoundaryForm(null); setIssue(null); removeSelection(); }
    } catch { if (alive.current) setIssue('chatBoundaryError'); }
    finally { if (alive.current) setBoundaryPending(false); }
  }

  async function send(question: string, mode: Mode = 'question', selected?: Selection) {
    if (inFlight.current || boundaryBlocked || boundaryPending || clearing || !identity || !hasBoundary) return;
    const controller = new AbortController(); inFlight.current = controller;
    const traceId = crypto.randomUUID(); lastDebugId.current = traceId;
    reportDebug(traceId, 'ui.submitted', { question, mode, viewedPdfPage: pageIndex + 1, identity, selection: selected });
    setPending(true); setIssue(null); setFailed(null);
    const expected = identity;
    try {
      const snapshot = await getCompanionSnapshot(book).catch(() => { throw new CompanionError('chatStorageError'); });
      if (!snapshot || controller.signal.aborted || !sameRequest(expected, identityOf(snapshot, pageIndex))) throw new CompanionError('chatStale');
      // Use the actually displayed page, including before its view save commits.
      snapshot.book = { ...snapshot.book, reading: { ...snapshot.book.reading, V: { ...snapshot.book.reading.V, pdf_page_index: pageIndex } } };
      const request = buildRequest(snapshot, question, mode, selected);
      const overlapPassages = prefixPassages(snapshot).candidates;
      const answer = await askCompanion(request, async (_messages, signal) => {
        const response = await fetch('/api/companion/ask', { method: 'POST', signal,
          headers: { 'Content-Type': 'application/json', ...(debugLog === 'enabled' ? { 'X-TaleAura-Debug-Id': traceId } : {}) }, body: JSON.stringify(request) });
        const result = await response.json();
        reportDebug(traceId, 'ui.response_received', { status: response.status, result });
        if (!response.ok) throw new CompanionError(errorKeys.has(result.error) ? result.error : 'chatUnavailable', result.reason);
        if (!sameRequest(result.identity, expected)) throw new CompanionError('chatStale');
        return result.answer;
      }, controller.signal, async () => {
        const latest = await getChatState(book).catch(() => { throw new CompanionError('chatStorageError'); });
        return latest && currentIdentity.current ? { ...identityOf(latest), contextBoundary: currentIdentity.current.contextBoundary } : null;
      }, { overlapPassages });
      if (controller.signal.aborted || !alive.current || !currentIdentity.current || !sameRequest(currentIdentity.current, expected)) throw new CompanionError('chatStale');
      const turn: Turn = { id: traceId, createdAt: Date.now(), request: expected, question: request.question, answer,
        passages: overlapPassages.filter(p => answer.sentences.some(s => s.sourceIds.includes(p.id))), coverage: request.coverage, mode };
      // Recheck stored book, K revision, generation and conversation epoch atomically.
      if (!await saveChatTurn(book, turn).catch(() => { throw new CompanionError('chatStorageError'); })) throw new CompanionError('chatStale');
      reportDebug(traceId, 'ui.ready_to_display', { persisted: true, turn });
      if (alive.current && !controller.signal.aborted) { setConfigured(true); setDraft(''); await refresh(); }
    } catch (error) {
      const debugKey = error instanceof CompanionError && error.key === 'chatInvalidAnswer' ? answerValidationMessage(error.reason) : error instanceof CompanionError && errorKeys.has(error.key as MessageKey) ? error.key as MessageKey : error instanceof DOMException && error.name === 'AbortError' ? 'chatStale' : 'chatUnavailable';
      reportDebug(traceId, alive.current && inFlight.current === controller ? 'ui.rejected' : 'ui.discarded', { messageKey: debugKey, localizedText: t(debugKey), reason: error instanceof CompanionError ? error.reason : undefined, aborted: controller.signal.aborted });
      if (alive.current && inFlight.current === controller) {
        const key = debugKey;
        setIssue(key); if (key !== 'chatStale') setFailed({ question, mode, selection: selected });
        if (key === 'chatSetup') setConfigured(false);
      }
    } finally {
      if (inFlight.current === controller) { inFlight.current = null; if (alive.current) setPending(false); }
    }
  }

  async function clear() {
    if (clearing) return;
    inFlight.current?.abort(); inFlight.current = null; setPending(false); setFailed(null); setClearing(true);
    try { await clearConversation(book); await refresh(); if (alive.current) { setClearPrompt(false); setIssue(null); } }
    catch { if (alive.current) setIssue('chatStorageError'); }
    finally { if (alive.current) setClearing(false); }
  }
  async function navigate(turn: Turn, passage: Passage) {
    try {
      const latest = await getChatState(book);
      if (!latest || !turnAllowed(turn, identityOf(latest, pageIndex))) throw new Error('stale');
      if (alive.current) showSource(passage.pdfPageIndex);
    } catch { if (alive.current) { setIssue('chatStale'); void refresh(); } }
  }
  const visible = !boundaryBlocked && !clearing && identity ? state!.conversation.turns.filter(turn => turnAllowed(turn, identity)) : [];
  const gated = !!identity && state!.conversation.turns.length > visible.length;
  const memoryCount = !boundaryBlocked && !clearing && identity ? (state!.conversation.memory ?? []).filter(note => memoryAllowed(note, identity)).length : 0;
  const disabled = pending || boundaryPending || boundaryBlocked || clearing || !identity || !hasBoundary;

  return <section className="companion-panel" aria-labelledby="companion-heading">
    <div className="section-heading"><h2 id="companion-heading">{t('companion')}</h2><button className="text-button small" disabled={clearing} onClick={() => setClearPrompt(true)}>{t('chatClear')}</button></div>
    <p className="boundary-status" role="status">{hasBoundary ? t(K.offset > 0 ? 'boundaryPartial' : 'boundary', { page: number(K.pdf_page_index + (K.offset > 0 ? 1 : 0)) }) : t('boundaryStart')}</p>
    <p className="small muted">{t('boundaryHelp')}</p>
    <p className="small muted" role="status">{t('chatMemoryStatus', { count: number(memoryCount) })}</p>
    <p className="small muted">{t('chatSessionHelp', { page: number(pageIndex + 1) })}</p>
    {debugLog !== 'off' && <p className="small muted" role="status">{t(debugLog === 'enabled' ? 'chatDebugEnabled' : 'chatDebugUnavailable')}</p>}
    <div className="text-panel-tools">
      <button className="quiet-button" disabled={boundaryPending || clearing || pageIndex + 1 < K.pdf_page_index || boundaryBlocked} onClick={() => setBoundaryForm('confirm')}>{t('confirmRead')}</button>
      <button className="text-button" disabled={boundaryPending || clearing || boundaryBlocked} onClick={() => { setBoundaryInput(String(K.pdf_page_index)); setBoundaryForm('correct'); }}>{t('correctBoundary')}</button>
    </div>
    {boundaryForm && !boundaryBlocked && <form className="boundary-form" onSubmit={event => { event.preventDefault(); void changeBoundary(); }}>
      {boundaryForm === 'confirm' ? <p>{t('confirmPrefix', { page: number(pageIndex + 1) })}</p> : <label>{t('boundaryPage')}<input type="text" inputMode="numeric" dir="ltr" value={boundaryInput} onChange={event => setBoundaryInput(event.target.value)} /></label>}
      <div className="text-panel-tools"><button className="primary-button" disabled={boundaryPending}>{t(boundaryForm === 'confirm' ? 'confirmBoundary' : 'saveBoundary')}</button><button type="button" className="quiet-button" onClick={() => setBoundaryForm(null)}>{t('cancelAction')}</button></div>
    </form>}
    {boundaryBlocked && !boundaryPending && <button className="quiet-button" onClick={() => void retryBoundary()}>{t('reloadBoundary')}</button>}
    {clearPrompt && <div className="boundary-form"><p>{t('chatClearConfirm')}</p><button className="quiet-button" disabled={clearing} onClick={() => void clear()}>{t('chatConfirmClear')}</button><button className="text-button" disabled={clearing} onClick={() => setClearPrompt(false)}>{t('cancelAction')}</button></div>}
    {!hasBoundary && <p className="muted">{t('chatEmpty')}</p>}
    {configured === false && <p className="small muted">{t(provider === 'ollama' ? 'chatSetupLocal' : 'chatSetup')}</p>}
    {gated && <p className="small muted">{t('chatGated')}</p>}
    <div className="chat-history" aria-label={t('companion')} ref={historyRef}>
      {visible.map(turn => {
        const answerT = translator(/(?:به\s*انگلیسی|in\s+English|English\s+(?:please|response|answer))/iu.test(turn.question) ? 'en' : 'fa');
        return <article className="chat-turn" key={turn.id} data-debug-turn={turn.id}>
          <p className="chat-question" dir="auto">{turn.question}</p>
          <div className="chat-answer" dir="auto">
            <span className="eyebrow">{t('chatProvenance')}</span>
            {turn.answer.kind !== 'answer' ? <p>{answerT(turn.answer.kind === 'clarify' ? 'chatClarify' : turn.answer.kind === 'boundary' ? 'chatBoundaryReply' : 'chatUnsupported')}</p> : turn.answer.sentences.map((sentence, i) => <div key={i}>
              <p dir="auto">{sentence.interpretation && <strong>{t('chatInterpretation')} </strong>}{sentence.text}</p>
              {sentence.quote && <details className="chat-evidence" onToggle={reportRendered}><summary>{t('chatEvidence')}</summary><blockquote dir="auto">{sentence.quote}</blockquote></details>}
              <div className="chat-citations">{sentence.sourceIds.map(id => {
                const source = turn.passages.find(p => p.id === id);
                return source ? <button className="text-button small" key={id} onClick={() => void navigate(turn, source)}>{t('textPage', { page: number(source.pdfPageIndex + 1) })}{source.printedPageLabel !== null && <> · {t('printedLabel')} <bdi>{source.printedPageLabel}</bdi></>}</button> : null;
              })}</div>
            </div>)}
            {(turn.mode === 'summary' || turn.coverage.limited) && <p className="small muted">{t('chatCoverage', { selected: number(turn.coverage.selectedCharacters), available: number(turn.coverage.availableCharacters), saved: number(turn.coverage.savedPages), eligible: number(turn.coverage.eligiblePages) })}{turn.coverage.limited && <> {t('chatLimited')}</>}</p>}
          </div>
        </article>;
      })}
    </div>
    {selection && <p className="small">{t(selectedAllowed ? 'chatSelected' : 'chatSelectionOutside', { page: number(selection.pdfPageIndex + 1) })} <button className="text-button" onClick={removeSelection}>{t('chatRemoveSelection')}</button></p>}
    <div className="chat-shortcuts">
      <button className="quiet-button small" disabled={disabled} onClick={() => void send(fa('chatSummaryQuestion'), 'summary')}>{t('chatSummary')}</button>
      <button className="quiet-button small" disabled={disabled || !selectedAllowed} onClick={() => void send(fa('chatExplainQuestion'), 'passage', selection!)}>{t('chatExplain')}</button>
      <button className="quiet-button small" disabled={disabled} onClick={() => { setDraft(fa('chatCharacterQuestion')); inputRef.current?.focus(); }}>{t('chatCharacter')}</button>
      <button className="quiet-button small" disabled={disabled} onClick={() => { setDraft(fa('chatRelationshipQuestion')); inputRef.current?.focus(); }}>{t('chatRelationship')}</button>
    </div>
    {!selection && <p className="small muted">{t('chatSelectPassage')}</p>}
    <form className="chat-composer" onSubmit={event => { event.preventDefault(); void send(draft, selection ? 'passage' : 'question', selection ?? undefined); }}>
      <label htmlFor="chat-question">{t('chatInput')}</label><textarea ref={inputRef} id="chat-question" value={draft} dir="auto" maxLength={2400} placeholder={t('chatPlaceholder')} onChange={event => setDraft(event.target.value)} disabled={disabled} rows={3} />
      <button className="primary-button" disabled={disabled || !draft.trim()}>{t(pending ? 'chatLoading' : 'chatSend')}</button>
    </form>
    {pending && <p className="small" role="status" ref={pendingRef}>{t('chatLoading')}</p>}
    {issue && <p className="error-text" role="alert" ref={issueRef}>{t(issue)}</p>}
    {failed && <button className="quiet-button" disabled={disabled} onClick={() => { void checkConfiguration(); void send(failed.question, failed.mode, failed.selection); }}>{t('chatRetry')}</button>}
    <p className="small muted">{t(provider === 'nvidia' ? 'chatPrivacyNvidia' : provider === 'openrouter' ? 'chatPrivacyRemote' : 'chatPrivacy')}</p>
  </section>;
}
