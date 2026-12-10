import { useEffect, useRef, useState } from 'react';
import { translator, type Language, type MessageKey } from './i18n';
import { connectCodex } from './codex-connect';
import APISettings from './APISettings';

type Account = { id: string; label: string; registration: string; connected: boolean };
type Status = { mode: 'configured' | 'chatgpt' | 'codex'; model: string; activeId: string | null; connected: boolean; modelAvailable: boolean;
  accounts: Account[]; models?: { id: string; label: string; compatible: boolean }[]; pending: boolean; checking?: boolean; imageAvailable?: boolean; error: string | null; welcome: boolean; configuredProvider: string; imageProvider: string; busy: boolean; codexLabel?: string | null };
const errors = new Set<MessageKey>(['gptSignInFailed', 'gptSignInExpired', 'gptStorageError', 'gptSignInRequired', 'gptPermissionRequired', 'gptRevocationUnknown', 'gptAccountLimit', 'chatBusy', 'chatTimeout', 'chatUnavailable', 'chatRateLimit', 'chatModelUnavailable', 'chatProviderDenied', 'chatGatewayDenied', 'chatStale']);
['codexModelUnavailable', 'codexReasoningUnavailable', 'codexCatalogUnavailable', 'codexMissing', 'codexUnavailable', 'codexLoginFailed', 'codexImageUnavailable', 'codexChatGPTRequired', 'codexSelectFirst'].forEach(key => errors.add(key as MessageKey));
['aiSettingsInvalid', 'aiSettingsStorage'].forEach(key => errors.add(key as MessageKey));
export const AI_PROVIDER_EVENT = 'taleaura-provider-changed';

export default function AISettings({ language }: { language: Language }) {
  const t = translator(language);
  const [status, setStatus] = useState<Status | null>(null);
  const [working, setWorking] = useState(false);
  const [issue, setIssue] = useState<MessageKey | null>(null);
  const [launch, setLaunch] = useState<string | null>(null);
  const alive = useRef(true), sequence = useRef(0), fingerprint = useRef('');
  async function refresh() {
    const request = ++sequence.current;
    try {
      const response = await fetch('/api/companion/chatgpt/status', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const next = await response.json() as Status;
      if (next.mode === 'codex') {
        const cli = await fetch('/api/companion/codex/status', { cache: 'no-store' });
        if (!cli.ok) throw new Error();
        const data = await cli.json();
        Object.assign(next, { model: data.model, models: data.models, connected: data.connected, modelAvailable: data.modelAvailable, checking: data.checking, imageAvailable: data.imageAvailable, pending: data.pending, error: data.error, busy: data.busy, welcome: false, codexLabel: data.label });
      }
      if (!alive.current || request !== sequence.current) return;
      if (!Array.isArray(next.accounts) || !['configured', 'chatgpt', 'codex'].includes(next.mode)) throw new Error();
      const key = `${next.mode}:${next.model}:${next.configuredProvider}:${next.activeId}:${next.connected}:${next.modelAvailable}:${next.codexLabel || ''}`;
      if (fingerprint.current && fingerprint.current !== key) window.dispatchEvent(new Event(AI_PROVIDER_EVENT));
      fingerprint.current = key;
      setStatus(next);
      if (!next.pending) setLaunch(null);
    } catch { if (alive.current && request === sequence.current) setIssue('chatUnavailable'); }
  }
  useEffect(() => {
    alive.current = true; void refresh();
    const focus = () => { void refresh(); };
    window.addEventListener('focus', focus);
    return () => { alive.current = false; sequence.current++; window.removeEventListener('focus', focus); };
  }, []);
  useEffect(() => {
    if (!status?.pending && !status?.checking && !status?.busy) return;
    // Poll local sign-in state only. No inference, token or model request.
    const timer = setInterval(() => { void refresh(); }, status.pending ? 1500 : 3000);
    return () => clearInterval(timer);
  }, [status?.pending, status?.checking, status?.busy]);

  async function connect() {
    if (working) return;
    // Reserve the window during the click so asynchronous local checks do not
    // trigger popup blocking. A blocked window always has a visible link.
    const popup = window.open('about:blank', 'taleaura-codex-sign-in');
    if (popup) popup.opener = null;
    setWorking(true); setIssue(null);
    try {
      const result = await connectCodex(status?.mode === 'codex');
      if (result.url) {
        if (popup && !popup.closed) popup.location.href = result.url;
        if (alive.current) setLaunch(result.url);
      } else popup?.close();
      await refresh();
    } catch (error) {
      popup?.close();
      const key = error instanceof Error ? error.message as MessageKey : 'codexLoginFailed';
      if (alive.current) setIssue(errors.has(key) ? key : 'codexLoginFailed');
      await refresh();
    } finally { if (alive.current) setWorking(false); }
  }

  async function action(name: string, input: object = {}, login = false) {
    if (working) return;
    const popup = login ? window.open('about:blank', '_blank') : null;
    if (popup) popup.opener = null;
    setWorking(true); setIssue(null);
    try {
      const backend = status?.mode === 'codex' && name !== 'select' ? 'codex' : 'chatgpt';
      const response = await fetch(`/api/companion/${backend}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (login) {
        const url = new URL(data.url);
        if (backend === 'codex' ? !['https://auth.openai.com', 'https://chatgpt.com'].includes(url.origin) : url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.pathname !== '/auth/launch') throw new Error('gptSignInFailed');
        if (popup) popup.location.href = url.href;
        if (alive.current && !popup) setLaunch(url.href);
      }
      await refresh();
    } catch (error) {
      popup?.close();
      const key = error instanceof Error ? error.message as MessageKey : 'gptSignInFailed';
      if (alive.current) setIssue(errors.has(key) ? key : 'gptSignInFailed');
    } finally { if (alive.current) setWorking(false); }
  }
  async function selectModel(model: string) {
    if (working) return;
    setWorking(true); setIssue(null);
    try {
      const response = await fetch('/api/companion/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codexModel: model }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      await refresh();
    } catch (error) { const key = error instanceof Error ? error.message as MessageKey : 'chatUnavailable'; if (alive.current) setIssue(errors.has(key) ? key : 'chatUnavailable'); }
    finally { if (alive.current) setWorking(false); }
  }
  const disabled = working || status?.busy === true || status?.checking === true;
  const error = issue || (!status?.checking && errors.has(status?.error as MessageKey) ? status!.error as MessageKey : null);
  return <section className="ai-settings" aria-labelledby="ai-settings-heading" aria-busy={working}>
    <h3 id="ai-settings-heading">{t('gptSettingsHeading')}</h3>
    <p className="muted">{t('gptSettingsIntro')}</p>
    {!status ? <button className="quiet-button" disabled={working} onClick={() => void refresh()}>{t('gptRefreshStatus')}</button> : <>
      <label className="setting-row"><span>{t('gptTextService')}</span><select disabled={disabled || status.pending} value={status.mode} onChange={event => event.target.value === 'codex' ? void connect() : void action('select', { mode: event.target.value, accountId: status.activeId })}>
        <option value="configured">{t('gptConfiguredService', { provider: status.configuredProvider === 'nvidia' ? 'NVIDIA' : status.configuredProvider === 'ollama' ? 'Ollama' : 'OpenRouter' })}</option>
        <option value="codex">{t('codexOption')}</option>
        <option value="chatgpt" disabled={!status.accounts.some(account => account.id === status.activeId && account.connected)}>{t('gptPlanOption')}</option>
      </select></label>
      {status.mode === 'chatgpt' && status.accounts.length > 0 && <label className="setting-row"><span>{t('gptAccount')}</span><select disabled={disabled || status.pending} value={status.activeId || ''} onChange={event => void action('select', { mode: 'chatgpt', accountId: event.target.value })}>
        {status.accounts.map(account => <option key={account.id} value={account.id} disabled={!account.connected}>{account.label} · {account.registration}</option>)}
      </select></label>}
      {status.mode === 'configured' && <APISettings language={language} disabled={disabled || status.pending} busyChanged={setWorking} changed={() => { window.dispatchEvent(new Event(AI_PROVIDER_EVENT)); void refresh(); }} />}
      {status.mode === 'codex' && <div className="ai-connection-card"><h4>{t('aiCodexHeading')}</h4><label className="ai-field"><span>{t('aiModel')}</span><select dir="ltr" value={status.model} disabled={disabled || status.pending || !status.connected} onChange={event => void selectModel(event.target.value)}>
        {!status.models?.some(m => m.id === status.model) && <option value={status.model}>{status.model}</option>}
        {status.models?.map(m => <option key={m.id} value={m.id} disabled={!m.compatible}>{m.label}{!m.compatible ? ` · ${t('aiModelIncompatible')}` : ''}</option>)}
      </select></label><p className="small muted">{t('aiCodexModelHelp')}</p></div>}
      {status.mode === 'chatgpt' && <p className="ai-model" dir="ltr"><code>{status.model}</code></p>}
      {status.mode === 'codex' && status.codexLabel && <p className="small muted">{t('gptAccount')}: <bdi>{status.codexLabel}</bdi></p>}
      {status.mode !== 'configured' && <p className="small muted">{t('gptReasoning')}</p>}
      {status.mode === 'codex' && <p className="inline-notice" role="status">{t(status.checking ? 'codexChecking' : status.connected ? status.modelAvailable && status.imageAvailable ? 'codexReady' : 'codexSignedIn' : status.pending ? 'gptWaiting' : 'gptSignInRequired')}</p>}
      {status.mode === 'chatgpt' && <p className="inline-notice" role="status">{t(status.connected ? 'gptUsingPlan' : 'gptSignInRequired')}</p>}
      <details className="ai-advanced" open={status.mode === 'codex' || status.mode === 'chatgpt' || status.pending}><summary>{t(status.mode === 'configured' ? 'aiAdvancedConnection' : 'aiConnection')}</summary><div className="ai-setting-actions">
        {status.pending ? <><span role="status">{t('gptWaiting')}</span>{status.mode === 'codex' && <button className="quiet-button" disabled={disabled} onClick={() => void connect()}>{t('gptOpenLogin')}</button>}<button className="quiet-button" disabled={working} onClick={() => void action('cancel')}>{t('cancelAction')}</button></> : <>
          {status.mode === 'codex' ? !status.connected && <button className="chatgpt-login" disabled={disabled} onClick={() => void connect()}>{t('codexLogin')}</button> : <button className="chatgpt-login" data-oai-siwc-button disabled={disabled} onClick={() => void action('login', status.activeId ? { accountId: status.activeId } : {}, true)}>{t('gptContinue')}</button>}
          {status.mode !== 'codex' && status.accounts.length > 0 && <button className="text-button" disabled={disabled} onClick={() => void action('login', {}, true)}>{t('gptAddAccount')}</button>}
          {status.connected && <><button className="quiet-button" disabled={disabled} onClick={() => void action('models')}>{t('gptCheckModel')}</button><button className="quiet-button" disabled={disabled} onClick={() => void action('logout')}>{t('gptSignOut')}</button></>}
        </>}
      </div></details>
      {launch && status.pending && <p><a href={launch} target="_blank" rel="noopener noreferrer">{t('gptOpenLogin')}</a></p>}
      {status.welcome && <div className="inline-notice" role="status"><strong>{t('gptWelcome')}</strong><p>{t('gptUsageHelp')}</p><button className="quiet-button" disabled={working} onClick={() => void action('welcome')}>{t('gptGotIt')}</button></div>}
      <p className="small muted">{t(status.mode === 'codex' ? 'codexUnifiedHelp' : status.mode === 'configured' ? 'aiApiImages' : 'gptImageLimit', { provider: status.imageProvider === 'cloudflare' ? 'Cloudflare' : 'NVIDIA' })}</p>
    </>}
    {error && <p className="error-text" role="alert">{t(error)}</p>}
    {status?.mode !== 'configured' && <><p className="small muted">{t('gptPrivacy')}</p><a className="small" href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">{t('gptManageUsage')}</a></>}
  </section>;
}
