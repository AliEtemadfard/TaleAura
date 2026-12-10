import { useEffect, useRef, useState } from 'react';
import { translator, type Language, type MessageKey } from './i18n';

type Provider = 'nvidia' | 'openrouter';
type Settings = { provider: string; busy: boolean; profiles: Record<Provider, { model: string; keyConfigured: boolean }> };
const knownErrors = new Set<MessageKey>(['aiSettingsInvalid', 'aiSettingsStorage', 'aiFreeModelRequired', 'aiKeyInvalid', 'aiModelsUnavailable', 'chatCredentials', 'chatRateLimit', 'chatBusy', 'chatUnavailable']);
export default function APISettings({ language, disabled, changed, busyChanged }: { language: Language; disabled: boolean; changed: () => void; busyChanged: (busy: boolean) => void }) {
  const t = translator(language), alive = useRef(true);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [provider, setProvider] = useState<Provider>('nvidia');
  const [model, setModel] = useState('');
  const [key, setKey] = useState(''), [showKey, setShowKey] = useState(false), [clearKey, setClearKey] = useState(false);
  const [models, setModels] = useState<string[]>([]), [working, setWorking] = useState(false);
  const [issue, setIssue] = useState<MessageKey | null>(null), [saved, setSaved] = useState(false);
  async function load() {
    setIssue(null);
    try {
      const response = await fetch('/api/companion/settings', { cache: 'no-store' });
      if (!response.ok) throw new Error('chatUnavailable');
      const data: Settings = await response.json();
      if (!alive.current) return;
      const selected = data.provider === 'openrouter' ? 'openrouter' : 'nvidia';
      setSettings(data); setProvider(selected); setModel(data.profiles[selected].model);
    } catch { if (alive.current) setIssue('chatUnavailable'); }
  }
  useEffect(() => { alive.current = true; void load(); return () => { alive.current = false; }; }, []);
  function choose(next: Provider) {
    setProvider(next); setModel(settings?.profiles[next].model || ''); setKey(''); setShowKey(false); setClearKey(false); setModels([]); setIssue(null); setSaved(false);
  }
  async function submit(catalog = false) {
    if (working || disabled) return;
    setWorking(true); busyChanged(true); setIssue(null); setSaved(false);
    try {
      const response = await fetch(`/api/companion/settings${catalog ? '/models' : ''}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(catalog ? { provider, ...(key.trim() ? { key: key.trim() } : {}) } : { provider, model: model.trim(), ...(key.trim() ? { key: key.trim() } : {}), clearKey }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (!alive.current) return;
      if (catalog) setModels(data.models);
      else { setSettings(data); setKey(''); setShowKey(false); setClearKey(false); setSaved(true); changed(); }
    } catch (error) {
      const errorKey = error instanceof Error ? error.message as MessageKey : 'chatUnavailable';
      if (alive.current) setIssue(knownErrors.has(errorKey) ? errorKey : 'chatUnavailable');
    } finally { if (alive.current) { setWorking(false); busyChanged(false); } }
  }
  const blocked = working || disabled;
  return <div className="ai-connection-card" aria-busy={working}>
    <h4>{t('aiApiHeading')}</h4>
    {!settings ? <button className="quiet-button" onClick={() => void load()}>{t('gptRefreshStatus')}</button> : <form onSubmit={event => { event.preventDefault(); void submit(); }}>
      <label className="ai-field"><span>{t('aiApiProvider')}</span><select disabled={blocked} value={provider} onChange={event => choose(event.target.value as Provider)}><option value="nvidia">NVIDIA</option><option value="openrouter">OpenRouter</option></select></label>
      <label className="ai-field"><span>{t('aiModel')}</span><input dir="ltr" list="ai-api-models" value={model} maxLength={160} required autoComplete="off" spellCheck={false} disabled={blocked} onChange={event => { setModel(event.target.value); setSaved(false); }} /></label>
      <datalist id="ai-api-models">{[...new Set([settings.profiles[provider].model, ...models])].map(id => <option key={id} value={id} />)}</datalist>
      <p className="small muted">{t('aiModelHelp')}</p>
      <div className="ai-field"><label htmlFor="ai-api-key">{t('aiApiKey')}</label><div className="ai-key-input"><input id="ai-api-key" dir="ltr" type={showKey ? 'text' : 'password'} value={key} maxLength={4096} autoComplete="new-password" spellCheck={false} disabled={blocked || clearKey} placeholder={t(settings.profiles[provider].keyConfigured ? 'aiKeyKeep' : 'aiKeyPlaceholder')} onChange={event => { setKey(event.target.value); setSaved(false); }} /><button type="button" className="quiet-button" aria-pressed={showKey} disabled={blocked || !key} onClick={() => setShowKey(!showKey)}>{t(showKey ? 'aiHideKey' : 'aiShowKey')}</button></div></div>
      <p className="small muted">{t(settings.profiles[provider].keyConfigured ? 'aiKeySaved' : 'aiKeyMissing')}</p>
      {settings.profiles[provider].keyConfigured && <label className="ai-clear-key"><input type="checkbox" checked={clearKey} disabled={blocked} onChange={event => { setClearKey(event.target.checked); setKey(''); setSaved(false); }} />{t('aiClearKey')}</label>}
      {provider === 'openrouter' && <p className="small muted">{t('aiOpenRouterFree')}</p>}
      <div className="ai-setting-actions"><button type="submit" className="primary-button" disabled={blocked || !model.trim()}>{t(working ? 'aiSaving' : 'aiSave')}</button><button type="button" className="quiet-button" disabled={blocked || clearKey || (!key.trim() && !settings.profiles[provider].keyConfigured)} onClick={() => void submit(true)}>{t('aiLoadModels')}</button></div>
      {saved && <p className="inline-notice" role="status">{t('aiSaved')}</p>}
    </form>}
    {issue && <p className="error-text" role="alert">{t(issue)}</p>}
    <p className="small muted">{t('aiKeyPrivacy')}</p>
  </div>;
}
