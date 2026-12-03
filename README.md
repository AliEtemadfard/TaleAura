# TaleAura / ai_book

A Persian PDF reader with a Persian/English interface, local text extraction and a grounded reading companion. The original PDF remains the main surface; the companion discusses only the explicitly confirmed reading prefix.

Source: [AliEtemadfard/TaleAura](https://github.com/AliEtemadfard/TaleAura), branch `main`. Completed authorized changes are published under [AGENTS.md](AGENTS.md). Source publication is not deployment.

**Status: Phase 3 implemented (2026-12-02).** **Verified:** production build, original Phase 2 extraction fixture and focused synthetic companion/provider-boundary checks. **NOT TESTED:** live-model quality, browser UI/RTL/LTR/citation navigation, IndexedDB migration/persistence and cross-tab races. Computer Use is prohibited. One explicitly authorized NVIDIA live smoke passed using synthetic text; no paid upgrade or deployment was performed.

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

For a trusted HTTP(S) proxy, set the server-only `TALEAURA_HTTPS_PROXY` origin in ignored `.env`. Node 20 fetch does not automatically inherit Windows system proxy settings. The explicit proxy applies only to remote provider requests; Vite, relay status and optional local Ollama stay local. Provider URLs/models stay fixed, TLS verification remains enabled, and a failed proxy does not trigger a direct connection or provider fallback. Proxy addresses/credentials are never returned to the browser or logged.

Without settings or a running relay, localized guidance appears and reading remains available. Submission/retry rechecks availability. Key/account (401/402), API permission (non-HTML 403), gateway/network denial (HTML 403), unavailable model (404), quota (429), timeout and invalid structured-answer failures have distinct safe categories; upstream bodies and keys are never displayed. An NVIDIA key cannot be used with OpenRouter settings.

NVIDIA requests are text-only, non-streaming JSON constrained by a required `json_schema` (including allowed source aliases), capped at 1,200 output tokens, with thinking disabled and no tools. Only the exact selected model is allowed. Existing K clipping, eligible history, citation/quote validation and stale-delivery checks still apply; model reasoning is never forwarded. Malformed/truncated answers are withheld rather than presented as provider/network success.

**Remote data:** only K-bounded excerpts, the current question and eligible recent chat are sent to NVIDIA. No PDF, image or video file is uploaded; Phase 2 extraction stays local and no OCR is added. The UI discloses the selected provider, and its account/data policies apply. A live CLI smoke using one tiny original synthetic Persian passage returned HTTP 200 and a validated supplied citation/quote on 2026-12-02. This verifies that one request worked, not corpus-wide Persian quality, spoiler immunity, quota duration, browser behavior or a latency benchmark. No live novel text or credential was logged/committed.

**Optional OpenRouter:** select `TALEAURA_AI_PROVIDER=openrouter`, set its separate API key and `TALEAURA_OPENROUTER_MODEL=openrouter/free` (or an available explicit `vendor/model:free`). Only free routes are accepted, with zero prompt/completion price caps, parameter support and `data_collection:deny`; no paid fallback. The [free router](https://openrouter.ai/docs/guides/routing/routers/free-router), [limits](https://openrouter.ai/docs/api/reference/limits) and [data policies](https://openrouter.ai/docs/guides/privacy/data-collection) apply; restrictive filtering can leave no endpoint. Do not put an NVIDIA key into the OpenRouter field.

**Optional Ollama:** select `TALEAURA_AI_PROVIDER=ollama`, set an installed `TALEAURA_OLLAMA_MODEL` and optionally its loopback URL/local-proxy key. Old provider-specific `.env` files remain supported; no automatic fallback changes providers.

A Vite `ECONNREFUSED 127.0.0.1:8787` means no relay was listening; it is not an NVIDIA credential error. The updated dev/preview commands wait for the relay listener before starting Vite. Existing old Vite-only sessions can use a separate `npm run companion` or be restarted with the updated `npm run dev`. Status returns only the TaleAura service marker, configured flag and provider, never a key; checking it consumes no model quota. An occupied port belonging to another service fails clearly rather than being killed or silently reused.

**Verified access diagnostic (2026-12-03):** the original running relay and a fresh relay both reproduced HTML HTTP 403. Direct Node requests also failed for the minimal synthetic chat and public metadata without a key. Windows HTTP, using its configured system proxy, returned HTTP 200 for the same metadata endpoint. The relay now supports an explicit server-only proxy using Undici 6 (compatible with Node 20.18). With the existing Windows proxy copied privately to ignored `.env`, one synthetic Persian request through the updated relay returned HTTP 200 and a schema-valid `clarify` response. A further CLI request through the restarted Vite, relay and NVIDIA path also returned HTTP 200 with a valid clarification. This verifies application-path connectivity/response handling, not a factual cited answer or broad model quality; browser interaction remains NOT TESTED. A separate minimal synthetic request earlier accepted the stored key with HTTP 200. The direct-versus-system-proxy mismatch explains the reproduced connection difference; the provider's internal blocking policy and long-term access stability remain **Unresolved**. HTML denials remain distinct from API permission errors: the body is canceled, never exposed, and only provider/status/category is logged. There is no automatic retry or alternate provider. PDF reading remains available.

This remains a **single-user local application**. The browser owns book/K state; the local relay is not a hosted authorization service. Hosting/authentication/server-owned K and deployment remain outside Phase 3.

## Read, confirm and ask

1. Import an accessible-text Persian PDF (50 MiB / 1,000-page limits). Read original pages using navigation, page entry, zoom and fit width. Reopening restores the last rendered view. Persian RTL / English LTR switches preserve book/page and never translate/restyle the PDF.
2. **Book text** below the PDF shows extraction progress and current-page raw/normalized blocks. Processing is incremental; retry failed pages or regenerate a new extraction generation. Closing the reader pauses it; reopening resumes. No OCR or invented text is used.
3. In **Reading companion**, select **I have read through this page**, then explicitly confirm that all PDF pages through it were read. New books start with K=F=(0,0). Opening pages changes only V. Confirmation sets K=(page index+1,0) and F=max(F,K). **Correct reading boundary** can lower K; enter 0 for none. F never authorizes chat. Failed corrections gate assistance until a conservative retry succeeds.
4. Ask a question, use summary/character/relationship shortcuts, or choose **Ask about passage** on a Book text block and then **Explain this passage**. A selection beyond K or from a stale generation is rejected before inference. Names are entered by you, never suggested from unread text. Answers default to Persian, even in the English interface; explicitly ask for English when wanted.
5. Answers show quoted evidence and clickable **PDF page** references; optional printed labels are separate. A click changes V only, with page navigation rather than exact highlighting. Interpretations are labeled; unsupported, ambiguous and future-dependent questions use neutral responses.
6. Summary coverage states how much available confirmed text was supplied. Sampling/missing extraction can limit coverage; excerpts are never advertised as a complete summary. Provider/storage errors offer intentional retry while reading stays available.
7. History is saved per book, up to 100 ordinary turns. Lowering K hides entire turns generated under a larger boundary and excludes them from future prompts. Clear the current book’s conversation separately. Switching books, boundary revisions, regeneration, clear-history epochs and deletion invalidate pending responses. Source-linked memory is saved separately from the 100-turn limit. Clearing this book's conversation also clears its memory. The later-phase character subsystem remains planned.

## Local book session and memory

**Confirmed, 2026-12-03:** keep the selected NVIDIA model and save book memory locally. This is application-managed memory, not a durable NVIDIA conversation or a promise that an API remembers a book after one upload.

1. Extract the PDF incrementally once per extraction generation and reuse those saved pages on reopening. No AI call is needed for extraction or session startup.
2. For each question, assemble companion instructions, viewed physical PDF page, confirmed boundary, question, relevant eligible original passages, saved source-linked notes and recent eligible conversation. The viewed page supplies context only; it never authorizes unread text.
3. Ask NVIDIA for a short structured answer using simple source aliases and exact quotations. Validate the format, canonical sources, quotation and current request identity before saving or displaying it.
4. Atomically save the chat turn and non-interpretive source-linked answer sentences in the same IndexedDB conversation record. Keep at most 200 notes / 200,000 serialized code points independently of the 100-turn history cap. Duplicate notes are refreshed; unsuccessful/refusal answers and interpretations add no notes.
5. On later questions, rank eligible notes, recheck their original raw source spans and include their supporting passages within the existing evidence budget. Clear conversation removes memory too; regeneration/deletion removes it, and lowering K gates it immediately. Old turns are not automatically backfilled into memory.

The companion shows the viewed page and eligible saved-note count in Persian/English. Memory grows from successful source-validated answers, not from silently reading or summarizing the whole novel. Citation/quote validation proves provenance, not semantic truth. Relevant context must still be sent with each NVIDIA request. No hosted file session, automatic provider repair/retry, whole-book remote upload or background inference is added.

**Verified live diagnostic, 2026-12-03:** one tiny original synthetic Persian question through the revised relay returned HTTP 200, kind `answer`, and a validated canonical citation. This verifies one response with the new prompt/short-source format, not general model quality, semantic truth or browser persistence.

Answer-validation failures now have distinct bilingual messages for malformed/schema-invalid output, unknown source IDs, quotation mismatch and truncation. The relay returns only the fixed rejection reason alongside the stable error key; the client also classifies its own validation failures. Older relay responses without a reason retain generic guidance. It does not diagnose an invalid API key or necessarily a bad question. The relay logs only the fixed rejection category (format/schema/sources/quote/truncated), never provider text, private reasoning or prompts. Retry remains explicit.

## Conversational name and response-format repair

**Verified diagnosis, 2026-12-03:** the local relay recorded four `schema` rejections. Those are malformed answer shapes, not evidence that the question, key or quotation was wrong. NVIDIA documents that `json_object` can omit requested fields for this model; it guarantees valid JSON syntax rather than the application schema. The NVIDIA adapter now requests strict `json_schema` with required answer fields, boolean interpretation, bounded sentence/source arrays and an enum of this request's short source aliases. See the [official model API](https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b/apireference) and [documented JSON-mode limitation](https://docs.nvidia.com/nim/large-language-models/2.1.6/get-started/advanced/get-started-nemotron-3.5-super-vl.html). Quote/source/request-identity validation still applies; no automatic repair call or permissive plain-text fallback is added. Optional OpenRouter/Ollama wire formats stay unchanged.

For names written in Latin letters, retrieval boosts plausible Persian spelling candidates using a small query-only consonant key after K clipping. This is a ranking hint, not a confirmed alias or a universal transliteration system. The strongest question match and neighbors retain space before saved-memory sources; explicit passage selection remains first. No original text or source span is rewritten. The prompt asks for a normal clarification when the name is absent or ambiguous, with bilingual guidance to use the PDF spelling or select its passage.

**Verified:** synthetic checks cover the required NVIDIA schema, source-ID allowlist, malformed output rejection, an HTTP-200 clarification for an unknown Latin name, native-name retrieval beyond a crowded early-page sample, crowded-memory priority and exclusion before K. **Verified live after proxy restart, 2026-12-03:** two tiny UTF-8 Persian synthetic fixtures using the Latin-name question both returned HTTP 200 through the actual relay/NVIDIA adapter. An explicit Persian/Latin name alias produced kind `answer` with a validated canonical citation; a passage without the name produced kind `unsupported`, with no validation error. No personal book text or model prose was logged. The initial attempt encountered a stopped proxy (`ECONNREFUSED`) and direct public metadata returned HTML HTTP 403; restoring the existing proxy allowed these checks to complete. **NOT TESTED:** the user's actual book question, browser interaction, broad transliteration/answer quality and long-term access stability.

## Quotation mismatch diagnosis and repair

**Verified current reason, 2026-12-03:** the user supplied the current manually started relay's `answer rejected (quote)` line. This means the answer had passed format/source-ID checks but its quotation did not occur literally in every cited supplied passage. JSON-schema constraints guarantee fields, not that a string is copied from a particular source. The reason alone cannot distinguish a model paraphrase, a wrong attached source, or PDF typography/whitespace differences. The older saved quote-error log predated the user's manual restart and was not treated as proof of the current failure.

The validator now first accepts ordinary exact matches. Otherwise it uses the existing conservative Persian normalizer and code-point source maps to look up whitespace-equivalent text, Arabic/Persian Yeh/Kaf and presentation-form ligatures within the already K-clipped cited passage. A unique match is mapped back to the ORIGINAL raw substring; that original text is displayed and saved. Every cited source must contain the same recovered raw quotation. A round-trip check rejects partial-ligature matches; ambiguous normalized occurrences, changed words/digits/punctuation/ZWNJ, missing suffixes and oversized spans remain invalid. No original PDF text is rewritten, no source is silently replaced, and no paraphrase is accepted as evidence.

**Verified:** focused pure-service and local-HTTP checks cover raw-quote restoration with line/paragraph breaks, tabs, repeated spaces, Yeh/Kaf, an astral prefix and ligatures; canonical answers can be validated again by the client. Negative checks cover paraphrases/changed facts, ambiguous spans, incompatible multi-source typography, partial ligatures, ZWNJ and absent/unread suffixes. Fixed rejection reasons reach the client without excerpts, prompts or key data. **NOT TESTED:** the actual user-book question, whether its quote difference is formatting or paraphrasing, browser interaction and broad model quality. No extra model/repair call is introduced.

The user's manually started npm process is left running. After updating the source, stop that session with Ctrl+C, run `npm run dev` again and reload the app so both relay and UI use the new validation path. Extraction regeneration, clearing memory and replacing the API key are not required for this change.

## Grounding, storage and limits

- Retrieval reads only the active book/generation and pages at/before K. It clips raw code points before normalization/ranking, including generation-bound partial positions if present; the UI confirms whole pages only. V/F never expand eligibility.
- Lexical matching reuses Phase 2 Persian normalization, nearby context and query-only Latin/Persian consonant keys for possible name spellings, bounded to 12 passages / 8,000 raw code points. At most four eligible recent turns / 6,000 serialized history code points and six eligible memory notes / 3,000 serialized code points are included. Memory sources share the existing 8,000-code-point passage budget. No embeddings, vector database, whole-book summaries or plot-bearing file metadata are sent.
- Each source retains document/generation, physical page, stable block/window ID and raw offsets. The model uses short request-local IDs (S1, S2, etc.); only known aliases are resolved back to canonical source IDs before validation/storage. Unknown citation IDs and unsupported quotations are rejected by both client and relay. Formatting-equivalent quotations are looked up through normalization maps and replaced with a unique exact ORIGINAL substring from each cited supplied passage before display/storage; no fuzzy matching is used. Exact quote checks establish provenance, **not semantic entailment**; pretrained knowledge/hallucinated interpretation remains a live-model evaluation limitation, not an absolute spoiler guarantee.
- IndexedDB v3 preserves books/PDFs/preferences/V/K/F and Phase 2 extraction stores, adding per-book conversation epochs/history. Its conversation records now also carry optional bounded memory; existing v3 records need no destructive schema migration. Incremental extraction, instance/generation write guards and deletion cleanup are retained. Regeneration clears chat and invalidates partial offsets conservatively; original PDF bytes are unchanged. Browser migration/race behavior remains NOT TESTED.
- PDF.js raw items/native coordinates, ordered raw text, normalized text and explicit length-changing code-point maps remain separate. Single-column ordering can fail on columns, tables, marginalia, mixed direction or unusual encodings. Non-horizontal pages are excluded from companion retrieval. Precise highlighting is not implemented.
- The relay has one concurrent request, a 90-second provider timeout and no automatic retries. Only bounded eligible excerpts, memory, viewed-page number and recent chat are sent to the selected configured provider on submission. No document/prompt/key logging or server chat storage is added; optional credentials remain relay-only. No model HTML or external links are rendered.
- Browser storage cleanup/private mode/quota eviction can remove the library; retain original PDFs. Reopening/reloading needs the local app server; no PWA/cloud-sync/offline-installation promise. No images, audio, OCR, translation learning, agents, paid calls or deployment.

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
