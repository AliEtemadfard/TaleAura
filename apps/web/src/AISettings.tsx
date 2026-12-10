import { useEffect, useRef, useState } from 'react';
import { translator, type Language, type MessageKey } from './i18n';

type Account = { id: string; label: string; registration: string; connected: boolean };
type Status = { mode: 'configured' | 'chatgpt' | 'codex'; model: string; activeId: string | null; connected: boolean; modelAvailable: boolean;
  accounts: Account[]; pending: boolean; error: string | null; welcome: boolean; configuredProvider: string; imageProvider: string; busy: boolean; codexLabel?: string | null };
const errors = new Set<MessageKey>(['gptSignInFailed', 'gptSignInExpired', 'gptStorageError', 'gptSignInRequired', 'gptPermissionRequired', 'gptRevocationUnknown', 'gptAccountLimit', 'chatBusy', 'chatUnavailable', 'chatRateLimit', 'chatModelUnavailable', 'chatProviderDenied', 'chatGatewayDenied', 'chatStale']);
['codexMissing', 'codexUnavailable', 'codexLoginFailed', 'codexImageUnavailable', 'codexChatGPTRequired', 'codexSelectFirst'].forEach(key => errors.add(key as MessageKey));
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
        Object.assign(next, { connected: data.connected, modelAvailable: data.modelAvailable, pending: data.pending, error: data.error, busy: data.busy, welcome: false, codexLabel: data.label });
      }
      if (!alive.current || request !== sequence.current) return;
      if (!Array.isArray(next.accounts) || !['configured', 'chatgpt', 'codex'].includes(next.mode)) throw new Error();
      const key = `${next.mode}:${next.activeId}:${next.connected}:${next.modelAvailable}:${next.codexLabel || ''}`;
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
    if (!status?.pending && !status?.busy) return;
    // Poll local sign-in state only. No inference, token or model request.
    const timer = setInterval(() => { void refresh(); }, status.pending ? 1500 : 3000);
    return () => clearInterval(timer);
  }, [status?.pending, status?.busy]);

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
  const disabled = working || status?.busy === true;
  const error = issue || (errors.has(status?.error as MessageKey) ? status!.error as MessageKey : null);
  return <section className="ai-settings" aria-labelledby="ai-settings-heading" aria-busy={working}>
    <h3 id="ai-settings-heading">{t('gptSettingsHeading')}</h3>
    <p className="muted">{t('gptSettingsIntro')}</p>
    {!status ? <button className="quiet-button" disabled={working} onClick={() => void refresh()}>{t('gptRefreshStatus')}</button> : <>
      <label className="setting-row"><span>{t('gptTextService')}</span><select disabled={disabled || status.pending} value={status.mode} onChange={event => void action('select', { mode: event.target.value, accountId: status.activeId })}>
        <option value="configured">{t('gptConfiguredService', { provider: status.configuredProvider === 'nvidia' ? 'NVIDIA' : status.configuredProvider === 'ollama' ? 'Ollama' : 'OpenRouter' })}</option>
        <option value="codex">{t('codexOption')}</option>
        <option value="chatgpt" disabled={!status.accounts.some(account => account.id === status.activeId && account.connected)}>{t('gptPlanOption')}</option>
      </select></label>
      {status.mode !== 'codex' && status.accounts.length > 0 && <label className="setting-row"><span>{t('gptAccount')}</span><select disabled={disabled || status.pending} value={status.activeId || ''} onChange={event => void action('select', { mode: 'chatgpt', accountId: event.target.value })}>
        {status.accounts.map(account => <option key={account.id} value={account.id} disabled={!account.connected}>{account.label} · {account.registration}</option>)}
      </select></label>}
      <p className="ai-model" dir="ltr">GPT-6 Luna · <code>gpt-6-luna</code></p>
      {status.mode === 'codex' && status.codexLabel && <p className="small muted">{t('gptAccount')}: <bdi>{status.codexLabel}</bdi></p>}
      <p className="small muted">{t('gptReasoning')}</p>
      {status.mode === 'codex' && <p className="inline-notice" role="status">{t(status.connected ? 'codexUsing' : 'gptSignInRequired')}</p>}
      {status.mode === 'chatgpt' && <p className="inline-notice" role="status">{t(status.connected ? 'gptUsingPlan' : 'gptSignInRequired')}</p>}
      <div className="ai-setting-actions">
        {status.pending ? <><span role="status">{t('gptWaiting')}</span><button className="quiet-button" disabled={working} onClick={() => void action('cancel')}>{t('cancelAction')}</button></> : <>
          <button className="chatgpt-login" data-oai-siwc-button disabled={disabled} onClick={() => void action('login', status.mode !== 'codex' && status.activeId ? { accountId: status.activeId } : {}, true)}>{t(status.mode === 'codex' ? 'codexLogin' : 'gptContinue')}</button>
          {status.mode !== 'codex' && status.accounts.length > 0 && <button className="text-button" disabled={disabled} onClick={() => void action('login', {}, true)}>{t('gptAddAccount')}</button>}
          {status.connected && <><button className="text-button" disabled={disabled} onClick={() => void action('models')}>{t('gptCheckModel')}</button><button className="text-button" disabled={disabled} onClick={() => void action('logout')}>{t('gptSignOut')}</button></>}
        </>}
      </div>
      {launch && status.pending && <p><a href={launch} target="_blank" rel="noopener noreferrer">{t('gptOpenLogin')}</a></p>}
      {status.welcome && <div className="inline-notice" role="status"><strong>{t('gptWelcome')}</strong><p>{t('gptUsageHelp')}</p><button className="quiet-button" disabled={working} onClick={() => void action('welcome')}>{t('gptGotIt')}</button></div>}
      <p className="small muted">{t(status.mode === 'codex' ? 'codexUnifiedHelp' : 'gptImageLimit', { provider: status.imageProvider === 'cloudflare' ? 'Cloudflare' : 'NVIDIA' })}</p>
    </>}
    {error && <p className="error-text" role="alert">{t(error)}</p>}
    <p className="small muted">{t('gptPrivacy')}</p>
    <a className="small" href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">{t('gptManageUsage')}</a>
  </section>;
}
