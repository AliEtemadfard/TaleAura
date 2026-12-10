# Unified Codex CLI connection

**Usage visibility, implemented 2026-12-10:** the [library dashboard](ai-usage.md) now reads official Codex quota windows/reset times and lifetime tokens when available, separately from local app counters and unknown charges. It cannot infer app-specific allowance consumption from account percentages. Metadata reads are briefly cached and cannot interrupt generation. Fresh ephemeral turns use total reported tokens rather than only the last model step; older records are not rewritten. Live account usage remains **NOT TESTED**.

Status: **Implemented, 2026-12-10**. **Confirmed:** one settings choice and one CLI-managed ChatGPT login for all existing text and image tasks. Selecting **Codex CLI · text and images** routes companion answers, whole-book cover briefs, reading-scene plans and native images through the installed Codex CLI. No direct-OAuth login or external image keys are required in this mode. Existing providers and the older [direct ChatGPT text connection](chatgpt.md) remain explicit alternatives, without automatic fallback.

The earlier Responses subscription limitation applies to that direct connection. [Official Codex documentation](https://learn.chatgpt.com/docs/image-generation) supports built-in image generation in the CLI using the same Codex allowance. Text stays fixed to `gpt-6-luna`; native artwork uses Codex's tool and its provider-managed image model. The user selects one service. Images can consume more shared allowance than text; actual account-wide remaining quota and unreported charges remain unknown here.

## Use it

1. Restart your own existing dev/relay processes, then run `npm run dev`. Existing manually started processes are deliberately left alone.
2. Open **Reading settings → AI service**, then select **Codex CLI · text and images**.
3. Choose **Sign in to Codex with ChatGPT**, complete the official OpenAI page and return to settings. The local TaleAura CLI instance reuses this login for text and images after restart.
4. Ask a companion question or explicitly request a scene as before. Existing new-import cover creation and explicit cover regeneration are unchanged. No separate image setup is needed in Codex mode.
5. **Check Luna access** refreshes metadata without inference. Missing Luna/native image access stops with an explicit error. **Sign out** leaves Codex selected but disabled.

Install a current Codex CLI. The relay resolves `codex.exe` on Windows or `codex` elsewhere. Optional server-only `TALEAURA_CODEX_CLI` accepts an absolute executable path (a native `.exe` on Windows); command strings and `.cmd` wrappers are rejected. No new dependency, global config edit or API key is needed. The existing loopback Origin/Host/JSON gates protect settings mutations; service/account changes are refused during generation.

## Implementation and privacy

`scripts/codex-provider.mjs` starts **`codex app-server --listen stdio://`**, the [official CLI client interface](https://learn.chatgpt.com/docs/app-server), using its versioned JSONL protocol. It uses CLI account/login, model/capability metadata and thread/turn methods. The CLI owns authentication and refresh; TaleAura never reads token files, forwards tokens to the browser or implements a private ChatGPT endpoint client. API-key/other-provider authentication is rejected.

The child has an app-owned ignored `.local/codex-cli` home, separate from global Codex configuration and conversations. Its environment contains only essential OS paths/localization and the explicitly configured proxy; API keys are not inherited. Codex's native `auto` credential store may choose OS credential storage or an ignored local file depending on platform. This is separate from direct-OAuth DPAPI storage. Never share or commit either directory. Global CLI login is not modified.

The isolated `taleaura_codex` provider profile uses CLI OpenAI authentication/default endpoint resolution, Responses wire format and zero configured request/stream retries. It does not set an arbitrary endpoint or API key. Reserved built-in provider configuration is untouched; strict configuration loading detects incompatibilities. Only the exact Luna model and required reasoning levels are accepted.

Every inference starts an ephemeral thread in a fresh disposable OS-temp directory, with a read-only sandbox and no approvals. Existing story instructions, bounded messages and JSON schemas become base instructions, input and `outputSchema`. Answer/scene effort is medium; cover briefs/image-tool orchestration use low. Shell, execution, code mode, plugins/apps, memories, hooks, web search, Computer Use and multi-agent features are disabled. Unexpected execution/tool events stop the child; approval/tool requests are denied. Browser input cannot supply executable paths, commands or models.

Text is accepted only after a successful matching completed turn, then passes the existing answer/brief/scene validators. Scene reuse still makes no image call. New images request one native tool invocation and require one completed `imageGeneration` item with inline image bytes. Returned file paths are never read. The native path requires PNG 1024x1024 and retains the existing browser decode/dimension checks. Wrong dimensions, missing/multiple images, quota errors and incomplete turns fail without retry/fallback. A second observed image start is interrupted; an already dispatched operation may still consume allowance.

Book instance, extraction generation, K/view, conversation/visual revisions, clear/deletion and late-delivery guards remain in shared application code. Only covers receive their separately authorized whole-book samples. Existing request deadlines and relevance repair limits remain. Cancellation stops only the child owned by this adapter. Disposable job directories are removed; ephemeral/history-off prevents intentional CLI conversation persistence. Native image artifact retention outside the job directory has not been live-verified.

Only final visible companion/cover text enters their already authorized private journals. Raw CLI stdout/stderr, auth URLs, credentials, reasoning and image bytes are not logged. Scene text remains excluded from server content journals. Covers retain the exact supplied art prompt; the tool may internally revise it, so identical tool-internal wording is not claimed. LLM metadata records provider `codex`, purpose, reported tokens and unknown actual charge. The image ledger uses one serialized file across providers and labels the native capability `codex/builtin-image-generation`; Codex mode shows no invented Cloudflare quota estimate and links to [ChatGPT usage](https://chatgpt.com/settings/usage).

`GET /api/companion/codex/status` checks CLI/account metadata; Origin-protected POST actions are `login`, `cancel`, `models`, `logout`. Existing protected provider preferences persist `mode=codex` across restarts. These routes accept no model or command line from the browser.

## Verification

**Verified:** installed **codex-cli 0.144.5** exposes the required app-server schemas and native image feature. A real isolated CLI accepted the strict configuration, completed initialization/account-read without inference and declared image generation available in its capability response. That isolated account was not signed in; this is protocol/capability evidence, not a generated image.

**Verified synthetic:** `npm run check:codex` uses an in-memory CLI double, original Persian fixtures and header-shaped synthetic PNG bytes. It checks one shared login, isolated environment/no API credentials, ephemeral read-only threads, split UTF-8 JSONL, schema/effort/model routing, native image events without reading returned paths, cancellation, quota/format/interrupted/unexpected-tool failures, real companion/cover/scene handlers without external image keys, K/view exclusion, malformed-brief stop before images and private usage/log exclusions. Existing ChatGPT, companion, cover, scene, extraction and startup regressions and production build/type check pass.

**NOT TESTED:** real CLI ChatGPT login/refresh, account/model entitlement, a real native image and its dimensions/quality/latency/retention, provider-internal behavior, browser popup/focus/RTL/LTR/responsiveness and browser storage. No live inference, paid API fallback, billing upgrade, Computer Use or deployment was performed.
