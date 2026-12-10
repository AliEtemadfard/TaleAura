// A single user action selects Codex, reuses a saved login, or starts one login.
// It never logs out, changes models or sends inference to check a connection.
export async function connectCodex(selected: boolean, fetcher: typeof fetch = fetch): Promise<{ alreadyConnected?: boolean; url?: string }> {
  const json = async (path: string, body?: object) => {
    const response = await fetcher(path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'codexUnavailable');
    return data;
  };
  if (!selected) await json('/api/companion/chatgpt/select', { mode: 'codex' });
  const state = await json('/api/companion/codex/status');
  if (state.connected === true) return { alreadyConnected: true };
  const result = await json('/api/companion/codex/login', {});
  if (result.alreadyConnected === true) return { alreadyConnected: true };
  const url = new URL(result.url);
  if (!['https://auth.openai.com', 'https://chatgpt.com'].includes(url.origin) || url.username || url.password) throw new Error('codexLoginFailed');
  return { url: url.href };
}
