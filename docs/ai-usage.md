# Library AI usage

Status: **Implemented, 2026-12-10**. **Confirmed:** a library section for tokens, cost and available Codex usage. The section preserves PDF reading, provider selection, prompts, K/view boundaries, memory, scene decisions and all generation safeguards. No inference or billing action is performed by usage reads.

## What the library shows

- **Local reported tokens:** input, output and total counts for all recorded attempts or today in UTC, including rejected/failed calls. Missing counts remain unknown; displayed totals are reported subtotals. Attempts and received images are counted separately.
- **Provider-reported USD cost:** only known costs are summed; a legitimate reported zero is distinguished from absent cost. Unknown charges are never converted to zero. A per-service table separates Codex, direct ChatGPT, NVIDIA, OpenRouter and Ollama. This is the local relay ledger, not the account-wide bill or recovery of unlogged past work.
- **Codex account usage:** expanding details reads provider-reported quota windows, used percentages, reset timestamps and lifetime account tokens when available. It does not attribute account-wide consumption to TaleAura. Window lengths are returned by the service, not assumed to be five hours or one week. Missing fields are labeled unavailable. Percentages are not calculated from tokens, and resetting/redeeming credits is not offered.
- **Illustrative API comparison:** an optional detail shows a hypothetical Standard API price for recorded `gpt-6-luna` text tokens only, assuming uncached input. [The official model reference](https://developers.openai.com/api/docs/models/gpt-6-luna), checked 2026-12-10, lists $0.10 input / $0.50 output per million tokens, with 2x input and 1.5x output rates above 272,000 input tokens. Image/tool charges, cache discounts/writes, speed and regional adjustments are excluded. This comparison is not a Codex charge, the user's bill or an estimate of included-plan allowance. [Codex pricing](https://learn.chatgpt.com/docs/pricing) distinguishes API billing from included plan usage.

The panel refreshes visible local data every 30 seconds and has a manual refresh button. Closing details stops account reads; reopening or refreshing uses a short-lived cached account report when still valid. Timestamps identify freshness. Local records can span earlier sessions/providers/accounts on this device; current Codex account metadata is a separate scope. No historical per-account attribution is invented.

## Data flow and privacy

`scripts/usage-summary.mjs` reduces the existing `.local/companion-usage.json` ledger to whitelisted counters. No raw ledger rows, traces, book IDs, model output, prompts or arbitrary model/provider strings are exposed. Unrecognized provider identifiers become `other`. The summary also computes the separately named hypothetical price, without modifying original cost records.

`GET /api/companion/usage` returns local summaries only. `GET /api/companion/usage?account=1` additionally queries the active Codex CLI connection through the official [app-server account metadata interface](https://learn.chatgpt.com/docs/app-server#6-rate-limits-chatgpt). The read-only methods are `account/rateLimits/read` and `account/usage/read`. API-key sessions, inactive CLI selection, missing sign-in, unsupported methods and network failures get explicit unavailable states. No API key, account secret, raw provider error, credit balance or account message is returned or logged. The existing loopback Host gate and no-CORS exposure remain.

Codex reports are coalesced and cached for 30 seconds in memory only, and invalidated on login/logout, auth changes and child shutdown. Rate-limit update events invalidate the cached report. Account identity changes prevent a late report from being delivered as the new account's usage. RPC metadata errors/timeouts do not stop an active generation. Quota and token activity can succeed independently, producing a truthful partial report.

Fresh ephemeral Codex threads now record their **total** reported token usage across model steps, with the older `last` field as a compatibility fallback. Reported counts received before a failed turn are persisted too. Older ledger entries are not rewritten or retroactively corrected, and absent image-model token counts/cost remain unknown. The provider's quota percentage is authoritative for the returned window even when local tokens are incomplete.

`apps/web/src/AIUsage.tsx` provides the bilingual library section with responsive stat cards, a provider table and labeled quota progress bars. Percentages above 100 remain visible numerically while the bar is capped visually. Currency is USD with enough decimal precision for small token amounts; reset/report times use the browser's locale/timezone. Only the today filter uses the explicitly labeled UTC date. Usage failures leave the library and PDFs usable.

## Verification

**Verified:** `npm run check:usage` exercises UTC filtering, provider grouping, partial tokens, known zero versus unknown cost, hypothetical pricing/long-context rules, secret/story-field exclusions, sanitized quota fields and the local HTTP route without starting an inactive CLI. Extended `check:codex` covers total versus last-step token reporting, cached/coalesced account reads, sanitized summaries, logout invalidation and a metadata timeout during active generation without child termination. The production build/type check and appropriate existing synthetic regressions pass.

**NOT TESTED:** a live signed-in account's quota/lifetime-token response, broad provider reporting completeness, browser appearance/interactions/RTL/LTR/responsiveness and browser storage. No live inference, billing upgrade, credit redemption or deployment was performed. Missing provider information stays unknown.
