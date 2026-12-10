import { useEffect, useRef, useState } from 'react';
import { translator, type Language } from './i18n';

type Counters = { attempts: number; inputTokens: number; outputTokens: number; totalTokens: number; missingTokenCalls: number;
  reportedCostUsd: number | null; knownCostCalls: number; unknownCostCalls: number; imagesReceived: number };
type Period = Counters & { providers: (Counters & { provider: string })[]; apiScenario: { usd: number | null; eligibleCalls: number; missingTokenCalls: number; rates: { model: string; source: string; checkedOn: string; inputUsdPerMillion: number; outputUsdPerMillion: number }[] } };
type Window = { usedPercent: number; windowDurationMins: number | null; resetsAt: number | null };
type Account = { status: string; checkedAt: string | null; lifetimeTokens: number | null; windows: { id: string; primary: Window | null; secondary: Window | null }[] };
type Report = { status: string; updatedAt: string | null; utcDay: string; all: Period; today: Period; activeProvider: string; codex: Account | null };

export default function AIUsage({ language }: { language: Language }) {
  const t = translator(language);
  const [report, setReport] = useState<Report | null>(null);
  const [period, setPeriod] = useState<'all' | 'today'>('all');
  const [open, setOpen] = useState(false), [loading, setLoading] = useState(false), [failed, setFailed] = useState(false);
  const sequence = useRef(0), controller = useRef<AbortController | null>(null);
  const number = (n: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(n);
  const money = (n: number | null) => n === null ? t('usageUnknown') : new Intl.NumberFormat(language, { style: 'currency', currency: 'USD', maximumFractionDigits: 8 }).format(n);
  const date = (value: string | number | null) => {
    if (value === null) return t('usageUnknown');
    const parsed = new Date(typeof value === 'number' ? value * 1000 : value);
    return Number.isFinite(parsed.getTime()) ? new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' }).format(parsed) : t('usageUnknown');
  };
  async function refresh(account: boolean) {
    controller.current?.abort();
    const abort = new AbortController(); controller.current = abort;
    const request = ++sequence.current; setLoading(true);
    try {
      const response = await fetch('/api/companion/usage' + (account ? '?account=1' : ''), { cache: 'no-store', signal: AbortSignal.any([abort.signal, AbortSignal.timeout(45_000)]) });
      if (!response.ok) throw new Error();
      const next = await response.json() as Report;
      if (!next.all || !next.today || !Array.isArray(next.all.providers)) throw new Error();
      if (request === sequence.current && !abort.signal.aborted) { setReport(next); setFailed(false); }
    } catch { if (request === sequence.current && !abort.signal.aborted) setFailed(true); }
    finally { if (request === sequence.current && !abort.signal.aborted) setLoading(false); }
  }
  useEffect(() => {
    void refresh(open);
    const timer = setInterval(() => { if (!document.hidden) void refresh(open); }, 30_000);
    const changed = () => { setReport(current => current ? { ...current, codex: null } : current); void refresh(open); };
    window.addEventListener('taleaura-provider-changed', changed);
    return () => { clearInterval(timer); sequence.current++; controller.current?.abort(); window.removeEventListener('taleaura-provider-changed', changed); };
  }, [open]);
  const value = report?.[period];
  const providerName = (provider: string) => ({ codex: 'Codex CLI', chatgpt: 'ChatGPT', nvidia: 'NVIDIA', openrouter: 'OpenRouter', ollama: 'Ollama' }[provider] || t('usageOther'));
  const quotaWindow = (window: Window, key: string) => <div className="usage-window" key={key}>
    <div><strong>{t('usagePercent', { percent: number(window.usedPercent) })}</strong><span>{window.windowDurationMins === null ? t('usageQuotaWindow') : t('usageWindowMinutes', { count: number(window.windowDurationMins) })}</span></div>
    <progress max={100} value={Math.min(100, window.usedPercent)} aria-label={t('usagePercent', { percent: number(window.usedPercent) })} />
    <p className="small muted">{t('usageResets', { time: date(window.resetsAt) })}</p>
  </div>;
  return <section className="ai-usage" aria-labelledby="usage-heading" aria-busy={loading}>
    <div className="usage-heading"><div><p className="eyebrow">{t('usageKicker')}</p><h2 id="usage-heading">{t('usageHeading')}</h2></div><button className="text-button" disabled={loading} onClick={() => void refresh(open)}>{t(loading ? 'usageLoading' : 'usageRefresh')}</button></div>
    {failed && <p className="error-text" role="alert">{t('usageLoadError')}</p>}
    {report?.status === 'unavailable' && <p className="inline-notice" role="status">{t('usageLedgerUnavailable')}</p>}
    {value && <>
      <label className="usage-period"><span>{t('usagePeriod')}</span><select value={period} onChange={event => setPeriod(event.target.value === 'today' ? 'today' : 'all')}><option value="all">{t('usageAll')}</option><option value="today">{t('usageToday')}</option></select></label>
      <div className="usage-stats">
        <div><span>{t('usageInput')}</span><strong>{number(value.inputTokens)}</strong></div>
        <div><span>{t('usageOutput')}</span><strong>{number(value.outputTokens)}</strong></div>
        <div><span>{t('usageTotal')}</span><strong>{number(value.totalTokens)}</strong></div>
        <div><span>{t('usageReportedCost')}</span><strong>{money(value.reportedCostUsd)}</strong></div>
      </div>
      <p className="small muted">{t('usageLocalScope', { calls: number(value.attempts), images: number(value.imagesReceived) })}</p>
      {value.missingTokenCalls > 0 && <p className="small muted">{t('usageMissingTokens', { count: number(value.missingTokenCalls) })}</p>}
      {value.unknownCostCalls > 0 && <p className="small muted">{t('usageMissingCost', { count: number(value.unknownCostCalls) })}</p>}
      {!value.attempts && report?.status === 'enabled' && <p className="small muted">{t('usageEmpty')}</p>}
    </>}
    <details className="usage-details" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{t('usageDetails')}</summary>
      {value && value.providers.length > 0 && <div className="usage-table-wrap"><table><caption className="small muted">{t('usageLocalTable')}</caption><thead><tr><th scope="col">{t('usageProvider')}</th><th scope="col">{t('usageCalls')}</th><th scope="col">{t('usageTotal')}</th><th scope="col">{t('usageReportedCost')}</th></tr></thead><tbody>{value.providers.map(row => <tr key={row.provider}><th scope="row">{providerName(row.provider)}</th><td>{number(row.attempts)}</td><td>{number(row.totalTokens)}</td><td>{money(row.reportedCostUsd)}</td></tr>)}</tbody></table></div>}
      <h3>{t('usageCodexHeading')}</h3><p className="small muted">{t('usageAccountScope')}</p>
      {report?.codex?.status === 'available' ? <>
        {report.codex.lifetimeTokens !== null && <p>{t('usageAccountTokens', { count: number(report.codex.lifetimeTokens) })}</p>}
        {report.codex.windows.map(bucket => <div key={bucket.id} className="usage-pool"><bdi>{bucket.id}</bdi>{bucket.primary && quotaWindow(bucket.primary, 'primary')}{bucket.secondary && quotaWindow(bucket.secondary, 'secondary')}</div>)}
        {!report.codex.windows.length && <p className="small muted">{t('usageQuotaUnavailable')}</p>}
        <p className="small muted">{t('usageChecked', { time: date(report.codex.checkedAt) })}</p>
      </> : <p className="small muted" role="status">{t(report?.codex?.status === 'inactive' ? 'usageCodexInactive' : report?.codex?.status === 'not_signed_in' ? 'usageCodexSignIn' : 'usageQuotaUnavailable')}</p>}
      <a className="small" href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">{t('gptManageUsage')}</a>
      <h3>{t('usageScenarioHeading')}</h3>
      <p><strong>{money(value?.apiScenario.usd ?? null)}</strong></p><p className="small muted">{t('usageScenarioHelp')}</p>
      {value?.apiScenario.rates?.map(rate => <div key={rate.model}><p className="small muted"><bdi>{rate.model}</bdi> · {t('usageScenarioRates', { input: money(rate.inputUsdPerMillion), output: money(rate.outputUsdPerMillion), date: rate.checkedOn })}</p><a className="small" href={rate.source} target="_blank" rel="noopener noreferrer">{t('usagePriceSource')}</a></div>)}
      <p className="small muted">{t('usageUpdated', { time: date(report?.updatedAt ?? null) })}</p>
    </details>
  </section>;
}
