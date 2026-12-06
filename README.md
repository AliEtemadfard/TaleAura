# TaleAura / ai_book

A Persian PDF reader with a Persian/English interface, local text extraction and a grounded reading companion. The original PDF remains the main surface; the companion discusses only the explicitly confirmed reading prefix.

Source: [AliEtemadfard/TaleAura](https://github.com/AliEtemadfard/TaleAura), branch `main`. Completed authorized changes are published under [AGENTS.md](AGENTS.md). Source publication is not deployment.

**Status: Phase 3 implemented (2026-12-02).** **Verified:** production build, original Phase 2 extraction fixture and focused synthetic companion/provider-boundary checks. **NOT TESTED:** live-model quality, browser UI/RTL/LTR/citation navigation, IndexedDB migration/persistence and cross-tab races. Computer Use is prohibited. One explicitly authorized NVIDIA live smoke passed using synthetic text; no paid upgrade or deployment was performed.

## Reading workspace

**Implemented scene amendment (2026-12-06):** **Story atmosphere** opens an optional gallery; **Show the atmosphere of this page** asks Nemotron whether to create a scene, reuse a previous illustration or show no scene. Only confirmed text through the viewed page is used. Local source-backed first descriptions preserve character/place art direction; exact face consistency is not guaranteed. Image costs/outcomes and a clearly labeled local Cloudflare allowance estimate are in ignored `.local/image-usage.json` and the gallery's usage details. Actual unreported cost/account balance remains unknown. See [scene usage, privacy and limitations](docs/reading-scenes.md). Restart your existing npm/relay session to load the new endpoints. **NOT TESTED:** live scene quality and browser behavior.

**Implemented UI redesign (2026-12-05):** a quiet cover-grid library with search/sorting and a continue-reading card; compact original-PDF navigation; and a companion that opens from the spark button beside the page controls. On wide screens it sits beside the book; on smaller screens it opens below it. The text icon opens source inspection. Reading-range settings and privacy/memory details appear on demand, with the selected service and excerpt-sharing disclosure visible in the companion. Ctrl/Command+Enter sends, ordinary Enter adds a newline, and Stop cancels a pending answer. Neutral decorative covers remain the fallback; the separately authorized [AI cover feature](#ai-book-covers) adds genuine generated artwork when configured. [Design and limits](docs/design.md#reader-first-redesign-implemented-2026-12-05).

**Verified:** production build, original extraction fixture and synthetic companion/provider checks. **NOT TESTED:** actual browser appearance, interactions, focus, RTL/LTR, responsive layout and browser storage. The existing manually started npm session is left running for the user to restart if needed.

## Run locally

Use Node.js **20.18 or newer** and npm, from this repository root:

```powershell
npm install
npm run dev
```

`npm run dev` now starts the companion relay on 8787 first, then Vite on 5173. One terminal is sufficient. It checks/reuses an existing recognized TaleAura relay and never starts a duplicate or stops an unrelated listener. Normal Ctrl+C closes Vite and a relay created by this command; a separately started relay is left running. No model request is made at startup. Missing/invalid provider settings leave a disabled companion endpoint while the reader still starts. Open `http://127.0.0.1:5173/`. Build and preview:

```powershell
npm run build
npm run preview
```

`npm run check:scenes` runs synthetic scene/provider/usage and storage-guard checks without live inference or personal books. It complements `check:cover`, `check:companion`, `check:extraction` and `check:dev`; it does not verify browser storage or rendering.

Preview uses `http://127.0.0.1:4173/` and the same automatic relay startup. Keep the same host/port for your library: IndexedDB is origin-specific. Build includes type checking. Dev/build pre-scripts prepare local PDF.js worker resources and license notices. Reading/extraction need no model or key.

## Configure the companion (NVIDIA-hosted API)

**Confirmed:** use NVIDIA Build model `nvidia/nemotron-3.5-super-vl-120b-a12b`. The relay calls the fixed `https://integrate.api.nvidia.com/v1/chat/completions` endpoint; no local model installation or GPU is needed. See the [official model API](https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b/apireference). The hosted development endpoint has account quotas; it is not an unlimited production-service promise. No billing upgrade or alternate-model/provider fallback is enabled.

1. Sign in at [NVIDIA Build API Keys](https://build.nvidia.com/settings/api-keys), complete account verification and generate a key. Keep it private; do not paste it into source code, `.env.example`, screenshots or logs.
2. If `.env` does not already exist, copy the example and edit **`.env`**, not `.env.example`:

```powershell
Copy-Item .env.example .env
```

Set `TALEAURA_AI_PROVIDER=nvidia`, retain `TALEAURA_NVIDIA_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b`, and fill `TALEAURA_NVIDIA_API_KEY` in the ignored `.env` only. Standard `NVIDIA_API_KEY` is accepted as a server-side alias. Never use a `VITE_` variable for credentials, and do not overwrite an existing `.env`. The real local key is excluded from publication; `.env.example` stays blank.

3. Run the app and relay together:

```powershell
npm run dev
```

`npm run companion` remains available for an intentionally separate relay, but is no longer required in another terminal. If an old Vite-only session is still running, stop that session with Ctrl+C and run the updated command once.

The relay binds to `127.0.0.1:8787`; Vite proxies `/api/companion` from port 5173 (preview 4173). Restart the managed command after changing `.env`; a separately started/reused relay must itself be restarted.

For a trusted HTTP(S) proxy, set the server-only `TALEAURA_HTTPS_PROXY` origin in ignored `.env`. Node 20 fetch does not automatically inherit Windows system proxy settings. The explicit proxy applies only to remote provider requests; Vite, relay status and optional local Ollama stay local. Provider URLs/models stay fixed, TLS verification remains enabled, and a failed proxy does not trigger a direct connection or provider fallback. Proxy configuration is never returned to the browser. Configured proxy origins/credentials are redacted from the opt-in local journal.

Without settings or a running relay, localized guidance appears and reading remains available. Submission/retry rechecks availability. Key/account (401/402), API permission (non-HTML 403), gateway/network denial (HTML 403), unavailable model (404), quota (429), timeout and invalid structured-answer failures have distinct safe categories; upstream bodies and keys are never displayed. An NVIDIA key cannot be used with OpenRouter settings.

NVIDIA requests are text-only, non-streaming JSON constrained by a required `json_schema` (including allowed source aliases), capped at 1,200 output tokens, with thinking disabled and no tools. Only the exact selected model is allowed. Existing K clipping, eligible history, citation/quote validation and stale-delivery checks still apply; model reasoning is never forwarded. Malformed/truncated answers are withheld rather than presented as provider/network success.

**Remote data:** only K-bounded excerpts, the current question and eligible recent chat are sent to NVIDIA. No PDF, image or video file is uploaded; Phase 2 extraction stays local and no OCR is added. The UI discloses the selected provider, and its account/data policies apply. A live CLI smoke using one tiny original synthetic Persian passage returned HTTP 200 and a validated supplied citation/quote on 2026-12-02. This verifies that one request worked, not corpus-wide Persian quality, spoiler immunity, quota duration, browser behavior or a latency benchmark. No live novel text or credential was logged/committed.

**Optional OpenRouter:** select `TALEAURA_AI_PROVIDER=openrouter`, set its separate API key and `TALEAURA_OPENROUTER_MODEL=openrouter/free` (or an available explicit `vendor/model:free`). Only free routes are accepted, with zero prompt/completion price caps, parameter support and `data_collection:deny`; no paid fallback. The [free router](https://openrouter.ai/docs/guides/routing/routers/free-router), [limits](https://openrouter.ai/docs/api/reference/limits) and [data policies](https://openrouter.ai/docs/guides/privacy/data-collection) apply; restrictive filtering can leave no endpoint. Do not put an NVIDIA key into the OpenRouter field.

**Optional Ollama:** select `TALEAURA_AI_PROVIDER=ollama`, set an installed `TALEAURA_OLLAMA_MODEL` and optionally its loopback URL/local-proxy key. Old provider-specific `.env` files remain supported; no automatic fallback changes providers.

A Vite `ECONNREFUSED 127.0.0.1:8787` means no relay was listening; it is not an NVIDIA credential error. The updated dev/preview commands wait for the relay listener before starting Vite. Existing old Vite-only sessions can use a separate `npm run companion` or be restarted with the updated `npm run dev`. Status returns only the TaleAura service marker, configured flag and provider, never a key; checking it consumes no model quota. An occupied port belonging to another service fails clearly rather than being killed or silently reused.

**Verified access diagnostic (2026-12-03):** the original running relay and a fresh relay both reproduced HTML HTTP 403. Direct Node requests also failed for the minimal synthetic chat and public metadata without a key. Windows HTTP, using its configured system proxy, returned HTTP 200 for the same metadata endpoint. The relay now supports an explicit server-only proxy using Undici 6 (compatible with Node 20.18). With the existing Windows proxy copied privately to ignored `.env`, one synthetic Persian request through the updated relay returned HTTP 200 and a schema-valid `clarify` response. A further CLI request through the restarted Vite, relay and NVIDIA path also returned HTTP 200 with a valid clarification. This verifies application-path connectivity/response handling, not a factual cited answer or broad model quality; browser interaction remains NOT TESTED. A separate minimal synthetic request earlier accepted the stored key with HTTP 200. The direct-versus-system-proxy mismatch explains the reproduced connection difference; the provider's internal blocking policy and long-term access stability remain **Unresolved**. HTML denials remain distinct from API permission errors: default mode cancels the body and logs only provider/status/category to the console. The explicitly enabled local debug journal can capture a bounded redacted error body without forwarding it to the reader. Transport failures are not retried automatically and there is no alternate provider. The bounded relevance-correction exception is described below. PDF reading remains available.

This remains a **single-user local application**. The browser owns book/K state; the local relay is not a hosted authorization service. Hosting/authentication/server-owned K and deployment remain outside Phase 3.

## AI book covers

**Confirmed, implemented 2026-12-05:** imported PDFs can have AI-generated cover artwork. The user explicitly authorizes whole-book access for covers and accepts possible story hints. This exception never extends the companion's K/view ceiling or enters its chat/memory. It changes library artwork only; the original PDF is untouched.

**Image provider update, 2026-12-06:** use Cloudflare Workers AI with `@cf/black-forest-labs/flux-2-klein-4b` on a **Workers Free** account. Cloudflare documents 10,000 free Neurons per day, shared across Workers AI usage; Free requests fail after the allowance, while Paid accounts can be charged beyond it. The app cannot verify your plan and never upgrades it. [Official pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/). No domain, Worker deployment or local GPU is needed for the REST call.

Get your own Account ID and Workers AI API token, then run `npm run configure:images` in PowerShell. The helper masks the token and writes only the three image settings into ignored `.env`, preserving existing chat keys. Account creation and issuing a personal token require your login; the local token remains private. The prior live connectivity check below is separate from this concise-brief revision. See [complete setup and troubleshooting](docs/image-provider.md). Restart your own running npm session (`Ctrl+C`, then `npm run dev`); this change does not restart or stop it. No browser key entry or `VITE_` credential is used. Covers still require NVIDIA as the selected companion provider for the art dossier. To retain legacy NVIDIA images, explicitly select `TALEAURA_IMAGE_PROVIDER=nvidia` and set `TALEAURA_NVIDIA_IMAGE_API_KEY`; old configurations without an image-provider setting retain NVIDIA behavior. There is no automatic provider fallback.

New imports queue one cover automatically. Existing books have **Create AI cover**, and completed covers have an explicit regeneration action. Processing continues while the app stays open, including while reading another book. Cancel is available in the library. Failures require intentional retry; an interrupted tab lease becomes an error rather than silently replaying provider calls. No background service runs after closing the app.

1. Reuse or incrementally extract accessible text locally, with per-page yields. Exclude unreliable non-horizontal pages. Source windows span the book rather than the confirmed prefix: at most 48 pages / 48,000 Unicode code points, evenly distributed from beginning to end, alternating beginning/middle/end windows within long pages. File/title metadata and chat are excluded. This is bounded sampling for long books, **not an exhaustive whole-book summary**; the cover details show page coverage and a sampling notice.
2. **Concise-brief amendment, 2026-12-06:** NVIDIA Nemotron creates a short visual brief, replacing the former detailed plot dossier. Visual essentials come first; a one- or two-sentence Persian plot comes last, capped at 280 Unicode characters. Era (distinct from publication date), place, useful characters, mood, one or two motifs, concept and colors have separate small budgets, totaling at most 1,100 characters of values. The prompt asks for fewer than 900 characters in practice and retains the existing 3,000-token completion ceiling as headroom, without raising it. Complete oversized responses are shortened locally; malformed/truncated JSON still stops before image dispatch. Bounded distributed excerpts and honest coverage remain; partial fields are accepted and no exact-quote/overlap gate is added.
3. Send a compact visual prompt of at most 1,600 Unicode characters (including Cloudflare multipart line endings) to the explicitly configured image provider. It prioritizes the focal subject, era, place, mood and colors; empty fields are omitted and old long dossiers are shortened too. Cloudflare uses the fixed [FLUX.2 klein 4B REST contract](https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/) with multipart `prompt`, `width=1024`, `height=1024`; the model fixes four steps internally, so no `steps` field is sent. Legacy NVIDIA uses its fixed [FLUX.1-schnell endpoint](https://docs.api.nvidia.com/nim/reference/black-forest-labs-flux_1-schnell-infer), four steps, `image: null`, no `seed`. Request one image, no provider/model fallback or automatic retry. The prompt calls for a quiet focal subject, negative space, two or three colors and no lettering/collage. The interface crops the image to a portrait cover and typesets the existing title separately. Account access, remaining quota, regional availability and actual visual quality remain **NOT TESTED**; no unlimited-service promise is made.
4. Validate bounded raster output, decode/check dimensions in the browser, then atomically save only for the current book instance, extraction generation and job identity. IndexedDB v4 adds a separate `covers` store. Deletion removes the cover too; regeneration invalidates prior artwork. K corrections leave the explicitly authorized whole-book cover eligible. Neither the brief nor image becomes companion context. Full-book cover content is excluded from companion debug events. Both provider stages have metadata-only entries in `.local/companion-usage.json`; image counts are reported separately and missing price remains unknown. Cancellation does not imply a provider refund.

The requested generation trace is **`.local/cover-debug.jsonl`**. Each correlated `traceId` records job start/success/failure, both fixed model names and response status, the **complete exact messages sent to the dossier model, including bounded PDF excerpts**, its visible returned text and any rejection category. It then records the compact validated brief and the **exact final prompt** and parameters sent to FLUX. For HTTP 422 it records only whitelisted field paths/error types from the validation envelope; raw provider bodies and input values are discarded. It records output MIME/encoded length and requested dimensions, then browser decode, local save and image-render events with actual dimensions; image bytes are omitted. Credentials, proxy secrets and reasoning fields are excluded. This local append-only log is separate from `.local/companion-debug.jsonl` and the metadata-only usage file; it contains book excerpts and may reveal plot, so it remains private until manually removed. It is ignored by Git and has no remote endpoint.

**Prior live connectivity check, 2026-12-06 (before the concise-brief revision):** one short synthetic Persian CLI run received HTTP 200 from NVIDIA and Cloudflare and saved a JPEG that decoded locally at 1024 x 1024. This verifies that one request only; revised-prompt live behavior, visual quality and browser behavior remain **NOT TESTED**. No paid upgrade or deployment.

**Verified:** production build/type checking, authorized extraction fixture and synthetic two-stage cover/provider/log checks (`npm run check:cover`), alongside companion/startup regressions. **NOT TESTED:** revised-prompt live behavior/output quality, actual raster rendering/crop/title readability, browser storage/migration, cancellation/cross-tab interactions and responsiveness. No live image call was made for this concise-brief revision.

## Read, confirm and ask

1. Import an accessible-text Persian PDF (50 MiB / 1,000-page limits). Read original pages using navigation, page entry, zoom and fit width. Reopening restores the last rendered view. Persian RTL / English LTR switches preserve book/page and never translate/restyle the PDF.
2. **Book text** below the PDF shows extraction progress and current-page raw/normalized blocks. Processing is incremental; retry failed pages or regenerate a new extraction generation. Closing the reader pauses it; reopening resumes. No OCR or invented text is used.
3. In **Reading companion**, select **I have read through this page**, then explicitly confirm that all PDF pages through it were read. New books start with K=F=(0,0). Opening pages changes only V. Confirmation sets K=(page index+1,0) and F=max(F,K). **Correct reading boundary** can lower K; enter 0 for none. F never authorizes chat. Failed corrections gate assistance until a conservative retry succeeds.
4. Ask a question, use summary/character/relationship shortcuts, or choose **Ask about passage** on a Book text block and then **Explain this passage**. A selection beyond K or from a stale generation is rejected before inference. Names are entered by you, never suggested from unread text. Answers default to Persian, even in the English interface; explicitly ask for English when wanted.
5. Answers show optional verified excerpts and clickable **PDF page** references; optional printed labels are separate. A click changes V only, with page navigation rather than exact highlighting. Interpretations are labeled; unsupported, ambiguous and future-dependent questions use neutral responses.
6. Summary coverage states how much available confirmed text was supplied. Sampling/missing extraction can limit coverage; excerpts are never advertised as a complete summary. Provider/storage errors offer intentional retry while reading stays available.
7. History is saved per book, up to 100 ordinary turns. Lowering K hides entire turns generated under a larger boundary and excludes them from future prompts. Clear the current book’s conversation separately. Switching books, boundary revisions, regeneration, clear-history epochs and deletion invalidate pending responses. Source-linked memory is saved separately from the 100-turn limit. Clearing this book's conversation also clears its memory. The later-phase character subsystem remains planned.

## Local book session and memory

**Confirmed, 2026-12-03:** keep the selected NVIDIA model and save book memory locally. This is application-managed memory, not a durable NVIDIA conversation or a promise that an API remembers a book after one upload.

1. Extract the PDF incrementally once per extraction generation and reuse those saved pages on reopening. No AI call is needed for extraction or session startup.
2. For each question, assemble companion instructions, viewed physical PDF page, confirmed boundary, question, relevant eligible original passages, saved source-linked notes and recent eligible conversation. The viewed page supplies context only; it never authorizes unread text.
3. Ask NVIDIA for a short structured answer using simple source aliases and exact quotations. Validate bounded format, overall text overlap, canonical related sources and current request identity before saving or displaying it. Quotations are optional.
4. Atomically save the chat turn and non-interpretive individually supported answer sentences (excluding shared-overlap and name-only hints) in the same IndexedDB conversation record. Keep at most 200 notes / 200,000 serialized code points independently of the 100-turn history cap. Duplicate notes are refreshed; unsuccessful/refusal answers and interpretations add no notes.
5. On later questions, rank eligible notes, recheck their original raw source spans and include their supporting passages within the existing evidence budget. Clear conversation removes memory too; regeneration/deletion removes it, and lowering K gates it immediately. Old turns are not automatically backfilled into memory.

The companion shows the viewed page and eligible saved-note count in Persian/English. Memory grows from successful source-validated answers, not from silently reading or summarizing the whole novel. Citation/quote validation proves provenance, not semantic truth. Relevant context must still be sent with each NVIDIA request. No hosted file session, whole-book remote upload or background inference is added. Only absent-overlap failures can trigger the bounded correction calls described below.

**Verified live diagnostic, 2026-12-03:** one tiny original synthetic Persian question through the revised relay returned HTTP 200, kind `answer`, and a validated canonical citation. This verifies one response with the new prompt/short-source format, not general model quality, semantic truth or browser persistence.

Current validation failures distinguish malformed/schema-invalid output, absent text overlap and truncation. Invalid quotation/source attachments alone no longer withhold an otherwise relevant answer: the service finds eligible supporting passages, drops unverified quote text and keeps related canonical sources. Older relay error keys remain localized for compatibility. Console logs contain fixed categories only; optional private debugging captures redacted content separately. Up to two relevance repairs are allowed only after no-overlap rejection.

## Conversational name and response-format repair

**Verified diagnosis, 2026-12-03:** the local relay recorded four `schema` rejections. Those are malformed answer shapes, not evidence that the question, key or quotation was wrong. NVIDIA documents that `json_object` can omit requested fields for this model; it guarantees valid JSON syntax rather than the application schema. The NVIDIA adapter now requests strict `json_schema` with required answer fields, boolean interpretation, bounded sentence/source arrays and an enum of this request's short source aliases. See the [official model API](https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b/apireference) and [documented JSON-mode limitation](https://docs.nvidia.com/nim/large-language-models/2.1.6/get-started/advanced/get-started-nemotron-3.5-super-vl.html). Quote/source/request-identity validation still applies; the overlap-relevance path below retains bounded shape/identity checks and never uses permissive plain-text fallback. Optional OpenRouter/Ollama wire formats stay unchanged.

For names written in Latin letters, retrieval boosts plausible Persian spelling candidates using a small query-only consonant key after K clipping. This is a ranking hint, not a confirmed alias or a universal transliteration system. The strongest question match and neighbors retain space before saved-memory sources; explicit passage selection remains first. No original text or source span is rewritten. The prompt asks for a normal clarification when the name is absent or ambiguous, with bilingual guidance to use the PDF spelling or select its passage.

**Verified:** synthetic checks cover the required NVIDIA schema, source-ID allowlist, malformed output rejection, an HTTP-200 clarification for an unknown Latin name, native-name retrieval beyond a crowded early-page sample, crowded-memory priority and exclusion before K. **Verified live after proxy restart, 2026-12-03:** two tiny UTF-8 Persian synthetic fixtures using the Latin-name question both returned HTTP 200 through the actual relay/NVIDIA adapter. An explicit Persian/Latin name alias produced kind `answer` with a validated canonical citation; a passage without the name produced kind `unsupported`, with no validation error. No personal book text or model prose was logged. The initial attempt encountered a stopped proxy (`ECONNREFUSED`) and direct public metadata returned HTML HTTP 403; restoring the existing proxy allowed these checks to complete. **NOT TESTED:** the user's actual book question, browser interaction, broad transliteration/answer quality and long-term access stability.

## Response overlap and page ceiling

**Confirmed, implemented 2026-12-05:** the user's revised policy replaces the shared-exact-quote requirement with a permissive overall relevance filter. The model receives the question, explicit `allowedThrough` page/partial-page ceiling and bounded relevant passages from the available prefix. The ceiling is `min(K, end of viewed PDF page)`; viewing cannot increase confirmed knowledge, and going backwards now restricts retrieval, selection, history, memory and late delivery without changing K/F. Request identity retains durable K/revision plus the captured context ceiling. The UI applies the live viewed page even before its view save completes.

A response passes if at least one sentence has a substantive original excerpt in ANY eligible passage, or meaningful word overlap with an eligible passage. The word path requires at least two distinct non-stopword tokens covering 25% of the answer sentence's content tokens. A long Persian/Latin consonant-name match is also a weak relevance hint; it is not a verified alias. Exact shared quotations, accurate model attachments and one witness per claim are no longer required. A found excerpt is recovered as original raw text and linked to its actual source; a nonexistent quotation is removed, with no empty evidence control. Unknown/misplaced model source IDs are corrected using actual matches. Plain-text rendering and bounded output shape remain.

The relay checks its supplied passages (still at most 12 / 8,000 code points). The browser additionally rechecks the complete locally available eligible prefix, retaining only related original windows on the saved turn; it does not upload that prefix. An omitted or unextracted source can still cause the relay's subset check to miss a valid response. Whole-answer relevance is deliberately permissive: a real quote or shared vocabulary does NOT establish every assertion, prevent a fabricated detail, or guarantee absence of model-prior spoilers. Cross-language prose without an excerpt or a recognizable name can still be missed. No semantic judge, embedding or additional verification-model call is introduced.

Responses with no sufficient overlap are withheld. Name-only/shared-overlap sentences do not become durable memory; non-interpretive sentences with their own quote/word overlap may be saved. Read-time memory/source checks, clear/deletion/generation gates and cancellation remain. Existing stored strict-era turns need no destructive migration and may be conservatively hidden after rewinding.

**Verified:** synthetic checks cover multi-source quotations, wrong attachment recovery, quote-free paraphrases, translated prose with an original excerpt, weak cross-script names, generic/unrelated output rejection, original-quote restoration, conservative memory and view-ceiling clipping/invalidation. Private saved responses can be replayed locally without inference; their content is never published. **NOT TESTED:** actual browser interaction/storage, live revised-model quality, semantic correctness and large-prefix responsiveness.

## Bounded quotation correction

This anchor is retained for existing links. Under the revised policy, automatic correction is for **no-overlap** responses rather than quotation mismatch. At most two relevance corrections follow the original call (three calls maximum), using the same allowed sources/model, one concurrent request and one 90-second deadline. Fixed instructions ask for a brief relevant answer; related paraphrases can pass immediately without additional calls. Intermediate errors are not displayed. Other failures retain explicit retry, with no paid/provider fallback. Debug records identify each `validation.rejected` as `overlap`; usage records label correction purpose `overlap_repair` (historical `quote_repair` entries remain unchanged).

Restart the existing npm session with Ctrl+C and `npm run dev`, then reload the app. No extraction regeneration, chat deletion or key change is needed.

## Local LLM usage and cost

**Confirmed, implemented 2026-12-05:** **`.local/companion-usage.json`** is an ordinary indented UTF-8 JSON file, created automatically by the relay independently of `TALEAURA_DEBUG_LOG`. It is ignored by Git and has no HTTP download endpoint. It contains no question, book identifiers, excerpts, model prose, credentials or reasoning. Recording adds no inference or account/billing API call. Existing debug history is not automatically imported; collection starts with the updated relay.

- `calls`: one entry per started attempt, with timestamp, trace ID, attempt number, `answer`/`overlap_repair` purpose, provider/model, transport/HTTP result, validation result, input/output/total tokens and cost. Rejected answers and correction attempts are counted too. Historical quote-repair records are preserved. Missing token values remain `null`; known input/output counts can be summed into total tokens.
- `cost.usd`: only an explicit provider-reported USD charge is stored; `cost.status` is `provider_reported` or `not_reported`. OpenRouter's documented `usage.cost` is recognized, including an explicit zero. NVIDIA token counts alone do not supply a monetary price, so its charge remains `null`. No tariff, currency conversion or free-charge assumption is invented. See [OpenRouter usage accounting](https://github.com/OpenRouterTeam/docs/blob/main/cookbook/administration/usage-accounting.mdx) and [NVIDIA token usage example](https://docs.nvidia.com/nim/large-language-models/2.1.5/get-started/quickstart).
- `totals`: started attempts, sums of **reported** token counts, `reportedCostUsd`, `unknownCostAttempts` and `missingUsageAttempts`. A reported cost sum of zero with unknown-cost attempts is **not** evidence that total spend was zero. This is a local usage record, not an account invoice or spending authorization.

Records survive restart. A pending attempt after interruption has an unresolved outcome/charge; it is never automatically replayed. A serialized temporary-file/rename write preserves the last complete JSON. If the file is corrupt or unwritable, a fixed terminal warning reports incomplete accounting and existing data is preserved; reading and answers remain available. The file remains until manually removed, independently of book/chat deletion. Use one relay per workspace; concurrent independent writers and forced-crash recovery are NOT TESTED. Synthetic checks cover attempt accounting, restart, reported zero/nonzero costs, missing usage, metadata-only storage and corruption/write failures.

## Grounding, storage and limits

- Retrieval reads only the active book/generation and pages at/before K. It clips raw code points before normalization/ranking, including generation-bound partial positions if present; the UI confirms whole pages only. V/F never expand eligibility.
- Lexical matching reuses Phase 2 Persian normalization, nearby context and query-only Latin/Persian consonant keys for possible name spellings, bounded to 12 passages / 8,000 raw code points. At most four eligible recent turns / 6,000 serialized history code points and six eligible memory notes / 3,000 serialized code points are included. Memory sources share the existing 8,000-code-point passage budget. No embeddings, vector database, whole-book summaries or plot-bearing file metadata are sent.
- Each source retains document/generation, physical page, stable block/window ID and raw offsets. The model uses short request-local IDs (S1, S2, etc.); only known aliases are resolved back to canonical source IDs before validation/storage. Unknown citation attachments can be corrected from actual eligible overlap. A displayed quotation is always recovered as original raw text from a matching source; absent quotations are omitted, and quote-free word/name overlap is allowed. This establishes broad relevance, **not semantic entailment**; pretrained knowledge/hallucinated interpretation remains a live-model evaluation limitation, not an absolute spoiler guarantee.
- IndexedDB v3 preserves books/PDFs/preferences/V/K/F and Phase 2 extraction stores, adding per-book conversation epochs/history. Its conversation records now also carry optional bounded memory; existing v3 records need no destructive schema migration. Incremental extraction, instance/generation write guards and deletion cleanup are retained. Regeneration clears chat and invalidates partial offsets conservatively; original PDF bytes are unchanged. Browser migration/race behavior remains NOT TESTED.
- PDF.js raw items/native coordinates, ordered raw text, normalized text and explicit length-changing code-point maps remain separate. Single-column ordering can fail on columns, tables, marginalia, mixed direction or unusual encodings. Non-horizontal pages are excluded from companion retrieval. Precise highlighting is not implemented.
- The relay has one concurrent request, a shared 90-second request deadline, including at most two relevance-correction calls. Transport/quota/credential failures are not retried automatically. Only bounded eligible excerpts, memory, viewed-page number/allowed ceiling and recent chat are sent to the selected configured provider on submission. Default console logging is non-content metadata only. The explicitly authorized private debug-file exception below captures content only when enabled. Credentials remain relay-only and redacted; no server chat service is added. No model HTML or external links are rendered.
- Browser storage cleanup/private mode/quota eviction can remove the library; retain original PDFs. Reopening/reloading needs the local app server; no PWA/cloud-sync/offline-installation promise. No images, audio, OCR, translation learning, agents, paid calls or deployment.

## Private companion debug log

**Confirmed, implemented 2026-12-03:** the user requested logging model inputs, returned/rejected outputs and what the companion shows. Enable `TALEAURA_DEBUG_LOG=1` in ignored root `.env`, restart the existing `npm run dev` session and reload the page. Set it to `0` and restart to stop capturing. The tracked `.env.example` defaults to `0`; the requested local configuration is enabled separately. The relay and browser both show whether the journal is enabled or unavailable.

The UTF-8 JSON Lines file is **`.local/companion-debug.jsonl`**, relative to the repository root. Each line has a timestamp, process session ID, sequence number, request `traceId`, event and data. The file is append-only across restarts, stays ignored by Git and is never sent to a remote logging service. No HTTP endpoint reads the file back. Earlier discarded answers cannot be recovered; only new observable events are captured. Clearing/deleting a book does not remove this separate diagnostic file; it remains until manually removed. The user has authorized this narrow content-logging exception; normal reader/chat storage and spoiler gates remain unchanged.

| Event | What is captured |
| --- | --- |
| `relay.request` | Browser request, including question, allowed evidence, eligible history/memory and boundary identities |
| `model.messages` | The actual system/user messages assembled for the model |
| `provider.request` | Selected provider URL and outgoing request body/settings/schema, with no authorization headers |
| `provider.response_headers` | Status, Content-Type, server and upstream request ID only |
| `provider.response_body` | Returned payload BEFORE answer validation, including `choices[0].message.content`, finish reason and usage when supplied; malformed bodies appear as `rawText` |
| `model.output` | Decoded model answer before source/quote validation and canonicalization |
| `validation.rejected` | Per-attempt no-overlap rejection, attempt number and whether another correction is planned |
| `validation.accepted` / `relay.response` | Canonical validated answer and successful response prepared for the browser |
| `relay.rejected` | Error key, validation reason, exception type, network code or timeout/abort state |
| `ui.submitted` / `ui.response_received` | Browser submission and the relay result received by the component |
| `ui.ready_to_display` | The validated turn after successful guarded local persistence |
| `ui.rejected` / `ui.discarded` | Local validation/storage/stale-delivery outcome and localized message prepared for display |
| `ui.rendered` | Client-reported text from the companion DOM after React commits, including error/pending text and changes when evidence is expanded; not a screenshot or independent rendering verification |

For a rejected answer, find its `relay.rejected` record, then use the same `traceId` to inspect `provider.response_body` and `model.output`. Compare the model quotation with `relay.request` passages. `ui.ready_to_display` does not by itself prove display; a later `ui.rendered` report records the client-observed text. Browser reports are best effort and can be lost on close/disconnection. They are diagnostic reports from this trusted local app, not server-certified proof of presentation.

Configured API keys and proxy credentials are redacted wherever encountered; authorization/cookie/password/secret and reasoning fields are redacted as well. Debugging does not expose hidden model thoughts or actions the API never returns. The selected model still has no tools, and thinking remains disabled. Model output in this file is unvalidated private diagnostic data: it can be wrong or exceed the reader's allowed story knowledge and is never fed into memory or displayed as grounded chat. Enabling the journal makes no inference call of its own; relevance corrections are independently authorized and carry attempt numbers under the same trace ID.

Existing request (100,000-byte) and provider-response (64,000-byte) limits remain. Partial provider bodies have `complete:false`; oversized journal events are explicitly marked `truncated`. Logs are not automatically rotated or deleted. Logging failures emit a fixed console warning and update the diagnostic status, while normal reading/answers remain available. Do not publish the journal; it contains book excerpts, questions and answers.

**Verified:** focused synthetic tests exercise actual local HTTP/file logging for accepted, malformed and quote-rejected responses; HTML error bodies; partial oversized responses; correlated UI reports; key/reasoning redaction; origin/event validation; logging disabled with no file creation; and unavailable log storage without blocking answers. **NOT TESTED:** actual browser-generated render reports, user book contents and forced-close capture completeness. No live model or personal book was used for logging verification.

## Verification

```powershell
npm run check:extraction
npm run check:companion
npm run check:dev
npm run build
```

**Verified:** original Persian PDF extraction (6 pages, 16 blocks, 45 mapped items), original items/coordinates/raw spans, stable IDs and length-changing normalization. Focused memory checks cover chat-limit survival, serialization/restore, duplicate/interpretation handling, original-source revalidation, book/instance/generation/clear/K gates, page context and citation alias rejection. Actual browser persistence remains NOT TESTED. Focused companion tests use synthetic text and a clearly test-only provider double: K-before-ranking/partial spans, V/F independence, other-book isolation, backward history gating, citation/quote allowlists, deferred stale delivery and actual local HTTP missing-configuration/origin checks. Remote-adapter tests use a synthetic fetch double to check the fixed API URL, server-only authorization, JSON format, free-only model restriction, zero price caps and rate-limit mapping; they never call a live provider. Synthetic proxy checks cover remote-only dispatch, private status, local Ollama bypass, invalid configuration and actual local CONNECT rejection without credential leakage or direct fallback. NVIDIA synthetic adapter checks additionally cover required response fields/source-ID enum, malformed fields withheld, normal unknown-name clarification, eligible Latin/Persian name ranking and retrieval with crowded memory, plus the exact model/non-thinking body, no leaked reasoning, wrong-provider keys, permission/model errors and truncated/malformed-answer rejection. The separate one-request live smoke is distinguished above. Production build includes type checking. No test framework was added. Focused `check:dev` verifies actual local relay readiness before web-process spawn, startup without credentials or with invalid configuration, reuse without duplicate/foreign-service shutdown, and cleanup of owned child/relay processes. It makes no provider request. A separate CLI smoke also started/stopped actual Vite preview, verified page/proxied status HTTP 200 and preserved the reused relay; browser interaction remains NOT TESTED. Local document links, UTF-8/Persian strings and publication exclusions were reviewed.

**NOT TESTED:** browser rendering/interaction, Persian/English RTL/LTR/mobile layout, citation navigation/focus, IndexedDB upgrade/persistence/restart/deletion/cross-tab races, responsiveness, broad live-model quality, OpenRouter/Ollama access or other accounts/regions, claim-level grounding/spoilers and latency. CLI success is not browser or live-model evidence. The Phase 2 extractor remains unchanged; its reader integration is build-checked, not manually exercised.

## Documents

| Document | Purpose |
| --- | --- |
| [Product](docs/product.md) | Confirmed scope and journeys |
| [Design](docs/design.md) | Reader, text and companion surfaces |
| [Architecture](docs/architecture.md) | Local schemas, retrieval, relay and lifecycle |
| [Spoiler policy](docs/spoiler-policy.md) | V/K/F, enforcement and future release gates |
| [Roadmap](docs/roadmap.md) | Delivered Phases 1–3; later phases remain planned |
| [Fixture notes](tests/fixtures/README.md) | Original authorized extraction fixture |

Dependencies stay pinned. [Vazirmatn notice](apps/web/public/licenses/Vazirmatn-OFL.txt) and [PDF.js notice](apps/web/public/licenses/PDFjs-LICENSE.txt) are retained. Secrets, private PDFs, extracted novels, chat, local tooling, dependencies and build output are excluded from publication; the original fixture is the sole permitted tracked PDF.
