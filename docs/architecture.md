# Technical architecture

Status: **Phase 3 local grounded companion implemented, 2026-12-02**. React/TypeScript, Vite, PDF.js and IndexedDB are retained. A minimal Node loopback relay integrates the selected NVIDIA model, free-only OpenRouter and optional local Ollama; Undici 6 provides explicit server-only HTTP(S) proxy support. No embeddings, remote book storage, OCR or complex job system are introduced. All supported PDFs are confirmed to contain accessible text. The former OCR plan and Phase 2A/2B split are superseded.

[Product](product.md) owns scope, [design](design.md) owns the experience, [spoiler policy](spoiler-policy.md) owns knowledge authorization, and [roadmap](roadmap.md) owns phase sequencing. Phases 1–3 are implemented; live-model quality and browser journeys remain NOT TESTED.

## Implemented components

| Component | Responsibility |
| --- | --- |
| `App.tsx` | Local library, import/remove, preferences, stable SHA-256 document identity and saved viewing position |
| `Reader.tsx` / `pdf.ts` | Original PDF rendering, page controls, zoom/fit, worker setup, resource cleanup and PDF errors |
| `extraction.ts` | Pure page ordering, raw-item preservation, paragraph-like blocks, normalization and source-offset mapping |
| `useExtraction.ts` | One-page incremental extraction, current-page priority, cancellation, retry/resume and progress |
| `BookTextPanel.tsx` | Collapsible bilingual current-page text inspection and source-page navigation |
| `storage.ts` | IndexedDB migration, atomic extraction, boundary and chat writes, deletion/epoch guards |
| `companion.ts` / `CompanionPanel.tsx` | K-clipped lexical retrieval, bounded context, source validation, delivery guards and bilingual chat |
| `scripts/companion-server.mjs` | Loopback Node HTTP relay, server-only provider configuration and response validation |
| `i18n.ts` / CSS | Centralized Persian/English copy, RTL/LTR shell and restrained literary styling |
| `scripts/check-extraction.mjs` | Focused CLI check using the existing original Persian PDF and the actual mapping module |

The relay adds one runtime dependency, pinned Undici 6, for proxy support on the supported Node 20.18 baseline; it is not imported by the web application. Vite's existing transpiler is reused by the CLI check without a second type check. The original-page renderer is unchanged; interface language/fonts never translate or restyle the PDF. The PDF.js worker, CMaps, standard fonts and WASM are local build assets; license notices remain included.

The [PDF.js API reference](https://mozilla.github.io/pdf.js/api/draft/api.js.html) is the primary library reference. The implementation uses page text content, item transforms and optional document page labels. That API does not establish correct reading order for every Persian PDF.

## Local data flow

1. Import validates a PDF and hashes its exact bytes. Metadata and the original blob are stored atomically, with a unique book `instanceId`. Existing duplicate PDFs retain their saved position.
2. Opening a book loads the same PDF.js document used for reading. Extraction starts after a short initial yield, even when the text panel is collapsed. No PDF is uploaded. Text is shared with the configured provider only on explicit companion submission, after boundary clipping.
3. A loop processes one page at a time, preferring the currently viewed unfinished page. PDF.js parses/extracts in its worker; ordering/normalization happens per page on the main thread, with a timer yield between pages. This avoids one whole-book synchronous operation but is not a measured responsiveness guarantee for unusually dense pages.
4. Each completed page and its manifest progress commit in one IndexedDB transaction. Reading does not wait for extraction. Failed pages are recorded without fabricated text and other pages continue; explicit retry attempts unfinished pages without duplicating completed rows.
5. Closing/switching the reader aborts the loop. Committed pages remain; reopening resumes incomplete work. Completed compatible generations are reused. A reload/crash may leave a processing status, which also resumes on reopen.
6. Regenerate creates a fresh generation and deletes prior extraction pages. A changed extraction/schema/PDF.js version also creates a fresh generation. This expires old source IDs explicitly; conversation history is cleared and pending requests invalidated rather than silently reusing offsets. A partial K is conservatively lowered to that physical page start; whole-page sentinels survive.

There is no persistent background process when the book/app is closed, no queue service, and no guarantee that a browser will continue work in a suspended tab. Closing the app requires reopening it from the local server; app assets are not service-worker cached.

## IndexedDB schema and migration

Database `ai-book` advances non-destructively through extraction version 2 to **3** for chat. Existing stores are retained, not recreated:

| Store | Key / purpose |
| --- | --- |
| `books` | SHA-256 `id`; filename, title, page count, size, dates, `instanceId`, `reading.V/K/F` |
| `pdfs` | Document ID; original PDF Blob |
| `preferences` | Named preference such as interface language |
| `extractions` | `documentId`; current extraction manifest |
| `extractedPages` | Composite `[documentId, generationId, pdfPageIndex]`; index on document ID for deletion |
| `conversations` | `documentId`; book-instance ID, clear-history epoch and up to 100 ordinary turns |

Migration adds `instanceId` only to legacy book records that lack it and creates missing extraction stores/index and the conversation store. It preserves PDF bytes, metadata, language, viewing position and `K/F`. Migration and browser-storage behavior are **NOT TESTED** in a real browser.

A manifest contains document ID, book-instance ID, generation UUID, extraction version, schema version, PDF.js version, page count, completed/failed page indexes, status and timestamp. Its statuses are `processing`, `paused`, `complete`, `failed`; these are local progress markers, not durable server jobs. Page `put` plus set-based completed indexes make repeat publication idempotent.

Every page/status write checks BOTH the current book instance and manifest generation within the same read/write transaction. Removal atomically deletes the book, PDF, manifest, all page rows and conversation. A stale session cannot write after deletion; reimporting identical bytes gets a new book instance, so an old run cannot attach itself to the replacement. A competing regeneration similarly invalidates older writes. This is implemented protection, not a browser race-test result. BroadcastChannel (when available), same-tab events and window-focus refresh invalidate companion views. These are hints; transactional guards remain authoritative. Cross-tab browser behavior is NOT TESTED.

A denied/full/blocked store produces localized errors and retry. Completed pages remain saved; extraction writes never update `V/K/F`. No binary PDF data uses localStorage. Browser quota eviction/site-data clearing can remove both books and extracted text; retain original PDFs.

## Document, generation and page identity

- `documentId` is the existing SHA-256 of exact original bytes. It is not a public authorization token. New bytes are a different book identity.
- `instanceId` separates successive imports of those same bytes after deletion.
- `extractionVersion` is currently `taleaura-text-1`; `schemaVersion` is 1 for extraction records (distinct from IndexedDB version 3). `pdfjsVersion` records the pinned engine. Bump algorithm/schema versions when ordering, normalization or serialization changes incompatibly.
- `generationId` is a UUID representing one extraction revision. Stable item/block IDs include document, version, generation, physical page index and an ordinal. Reopen/retry reuse them; regeneration deliberately changes them.
- `pdfPageIndex` is zero-based and authoritative for order/navigation. PDF.js page calls use index + 1. `printedPageLabel` is an optional exact string from the PDF page-label catalog, not inferred from page text or used for ordering. A number drawn on a page may exist even when the catalog provides no label.
- Each page has explicit previous/next physical page indexes in the same document/generation. Blocks never span pages. No semantic paragraph-continuation claim or cross-page text concatenation is made.

The Phase 0 names `document_id`, `extraction_revision_id`, and `pdf_page_index` correspond to current local `documentId`, `generationId` plus version fields, and `pdfPageIndex`. The current camelCase contract is authoritative for Phase 2; the loopback companion API carries a bounded subset of these fields, never native items or a PDF blob.

## Raw content, ordering and blocks

`getTextContent` requests `disableNormalization: true` and marked-content items. `rawItems` preserves every returned item, its original source-array index, stable ID and original fields. Text items retain `str`, direction, font name, transform, width, height and end-of-line hint; marked-content items and font styles are also retained. This is raw PDF.js output, not the original PDF byte stream. The original blob remains stored separately.

The practical ordering strategy targets ordinary horizontal, single-column Persian novels:

1. Map item baseline positions through the page viewport transform; group nearby baselines into lines using a font-height tolerance.
2. Sort lines top to bottom. Within a line, sort fragments right to left for Persian/RTL content, otherwise left to right. PDF.js item strings are never reversed, rewritten or translated.
3. Preserve each item string exactly. Insert a space only where geometric separation warrants it and neighboring item strings have no whitespace. Join lines with a newline.
4. Infer paragraph-like breaks from unusually large line gaps or font-height changes; split long groups around 1,600 code points at line boundaries. These are practical retrieval-sized blocks, not guaranteed author paragraph boundaries.

`rawText` is this ordered assembly, with untouched item strings and explicit synthesized separators. It differs from original item-array order; the original items remain intact. `separators` identify synthetic spaces/line/paragraph breaks, so they are not falsely attributed to a PDF item. Each block stores half-open raw-page offsets and item spans mapping back to original strings.

Columns, tables, marginal notes, unusual encodings, overlapping glyphs, vertical/rotated text and line-level mixed-direction fragments can produce wrong order. Non-horizontal items receive a warning; there is no exhaustive layout classifier. An empty page is reported as having no accessible text. Missing words are never reconstructed and OCR is not offered. No claim of perfect extraction or measured corpus-wide accuracy is made.

## Normalization and offset mapping

Raw and normalized text are separate. Normalization only:

- maps Arabic Yeh/Kaf to Persian forms;
- expands Unicode Arabic presentation forms to their base compatibility characters;
- regularizes CR/LF and repeated whitespace while retaining line/paragraph boundaries;
- preserves meaningful punctuation, digits, diacritics and Persian ZWNJ/half-spaces.

It does not spell-correct, summarize, translate, globally compatibility-normalize unrelated characters or reverse strings. Leading/trailing whitespace is trimmed only in normalized blocks; raw items/text remain available.

**All text spans count Unicode code points, not UTF-16 units or bytes.** Block `rawStart/rawEnd` refer to page `rawText`. `normalizedStart/normalizedEnd` refer to page `normalizedText`. Each block also has `normalizedText`, `normalizationMap` and `itemSpans`.

A normalization segment contains `{normalizedStart, normalizedEnd, rawStart, rawEnd, linear}`. Normalized offsets are local to the block; raw offsets are absolute within the page. Consecutive one-to-one mappings are compressed. Expanding a ligature or collapsing whitespace creates a non-linear segment covering its full original raw range. `rawRangeForNormalized` converts ranges conservatively; it never treats normalized indexes as raw indexes. To map onward, intersect raw ranges with `itemSpans`, then consult the preserved item/transform.

## Source contract and coordinates

A block includes `{documentId, extractionVersion, generationId, pdfPageIndex, id, rawStart, rawEnd}` plus normalization/item maps. Each item span contains `{itemId, itemStart, itemEnd, rawStart, rawEnd}`; item offsets address the original item string. Block/line separators can have no source item and remain identified as synthetic.

A page retains its native view box, rotation and viewport transform. Coordinates are the original PDF.js item transforms/dimensions in PDF user space, not fabricated normalized highlight boxes. Approximate glyph extents can be derived later, but width/height do not guarantee precise glyph boxes. No exact visual highlighting is implemented or claimed. The text panel's source action sets the physical page and focuses/scrolls the original PDF viewport; it does not modify `K/F`.

For filtering, a partial `K` must use raw-page code-point positions in a known extraction generation. The current UI confirms only whole-page sentinels. Clip raw evidence before retrieval; use explicit maps when relating normalized matches to raw spans. Regeneration must expire/remap partial boundaries and derived citations before any AI use. Whole-document extraction and manual text inspection do not authorize a model to use future content.

## Verification and limits

`npm run check:extraction` passes on the supplied original six-page Persian text PDF: **6 pages, 16 blocks, 45 mapped text items**. It checks known Persian words on the expected pages, identity/labels/neighbor indexes, original-item preservation, deterministic block IDs, raw-item spans/coordinates and length-changing normalization (including an astral character, ligature, ZWNJ, punctuation and paragraphs). It uses the actual pure extraction module, not a second implementation, and logs counts rather than book contents.

`npm run build` passes with type checking. Browser rendering/interactions, storage upgrade/persistence/deletion races, cross-tab notifications and responsiveness remain **NOT TESTED**. No browser automation is used. The fixture is focused evidence, not a broad extraction-quality benchmark or PDF accessibility certification.

## Phase 3 companion implementation

**Confirmed:** K is authoritative; V and F cannot expand evidence eligibility. Whole-page confirmation `(i+1,0)` and correction are separate from saveView. Boundary writes compare book instance and boundary_revision, retain F=max(F,K), increment the revision and preserve the latest V. A failed correction hides assistance until a conservative retry commits; conflicts never silently choose a larger K. Confirmation events are represented by current boundary/revision, not a separate audit log.

Retrieval opens an IndexedDB cursor only over the active generation's physical pages at/before K. It clips raw code points before normalization, windowing or scoring; partial offsets require matching boundary_generation and a valid page offset. Non-horizontal pages are excluded. Existing normalized blocks and the shared Persian normalizer handle Yeh/Kaf and presentation forms; matching additionally ignores diacritics/ZWNJ. Lexical scores and nearby windows select at most 12 passages / 8,000 raw code points. Each window is at most 700 code points and retains block ID, document/generation, physical page, printed label and raw offsets. No embeddings or whole-book metadata are sent. Selection carries source coordinates only and cannot bypass K. Summaries sample across the eligible available prefix; coverage is computed locally and always displayed for summaries, including missing extraction pages.

History is up to 100 persisted request/answer pairs per book, with book-instance/generation, K snapshot/revision, conversation epoch, sources and coverage. Only turns whose entire original boundary fits under current K are visible or usable; this conservatively hides even an early-only answer generated under a later K. At most four eligible recent turns and 6,000 serialized history code points enter context. They are quoted untrusted history, never factual evidence. The confirmed 2026-12-03 amendment adds optional source-linked memory to the same conversation record. Clearing history clears memory and rotates its epoch; regeneration clears history; deletion removes it. History stays in IndexedDB and is not server-persisted.

The shared service separates system policy from quoted data. Persian is default; explicit English requests are honored. The provider receives explicit task/reader-position context and returns structured answer sentences with short request-local source IDs (S1, S2, etc.), short verbatim quotes and interpretation flags. Known short aliases are resolved to the original canonical IDs before validation/storage; arbitrary IDs remain invalid. Both relay and client reject unknown IDs or quotes absent from their cited passages. Non-answer output is reduced to fixed neutral clarification/unsupported/boundary copy, so arbitrary model prose in a refusal is never displayed. Source buttons resolve only supplied metadata, recheck current eligibility and update V only. Exact quote validation is not proof of semantic entailment: a model can attach a true quote to a false interpretation. Human/live-model grounding evaluation remains NOT TESTED.

Reader/companion mount effects restore their liveness flags when effects restart during development reloads; cleanup still gates late updates. This is source/build checked, not browser HMR evidence.

Before submission and after response, the client reloads durable state. Atomic chat publication again checks instance, generation, exact K/revision and clear-history epoch. In-flight changes cancel/discard output; source navigation checks eligibility again. Notifications improve local/cross-tab freshness but are not the write guard. Transactions are implemented and reviewed; real IndexedDB upgrade/race behavior remains NOT TESTED.

**Proposed implementation choice, implemented:** `npm run dev` and `npm run preview` use scripts/dev.mjs to bind a single-user relay on 127.0.0.1:8787 before spawning Vite. scripts/companion-server.mjs exports the shared configured-server factory, loading the ignored root .env. A recognized existing relay is reused via its non-secret service marker; another service on the port is rejected. Normal shutdown closes only owned child/relay processes; reused relays are preserved. No inference runs at startup. Invalid provider settings yield a disabled companion endpoint and a safe CLI diagnostic, so reading can still start; this never selects a different live provider. `npm run companion` remains available for separate operation. Focused CLI socket/process checks cover readiness, reuse and cleanup without credentials or model calls. Existing Vite dev/preview servers proxy `/api/companion/status` and `/api/companion/ask`; ports 5173/4173 are fixed. Node built-ins and existing Vite transpilation load the same pure TypeScript service. Undici 6 adds per-relay remote-provider proxy transport without a global dispatcher. Optional server-only `TALEAURA_HTTPS_PROXY` accepts an HTTP(S) proxy origin from ignored `.env`; it does not inherit Windows settings automatically. Local status/Vite/Ollama traffic bypasses it. Fixed provider URLs, HTTPS verification, no direct fallback and relay-owned dispatcher cleanup remain enforced. Invalid proxy settings use the existing disabled-companion startup behavior. Proxy configuration is never exposed to browser status or error responses. `.env.example` contains empty/redacted names; `.env` is ignored. New configuration defaults to TALEAURA_AI_PROVIDER=nvidia and the exact nvidia/nemotron-3.5-super-vl-120b-a12b model, requiring TALEAURA_NVIDIA_API_KEY (or server-only NVIDIA_API_KEY). NVIDIA uses a fixed HTTPS endpoint, non-streaming required JSON-schema output, thinking disabled, no tools, 1,200 output tokens and no provider/model fallback. Other NVIDIA models are rejected. Optional OpenRouter uses TALEAURA_AI_PROVIDER=openrouter, TALEAURA_OPENROUTER_MODEL=openrouter/free and its own key. The remote URL is fixed HTTPS; credentials remain relay-only. Only openrouter/free or vendor/model:free is accepted, with zero prompt/completion price caps, JSON output, require_parameters and data_collection:deny. No paid fallback/tools are configured. Quota errors have localized handling. Regional/account access, capacity, privacy compliance and live model quality remain NOT TESTED. Optional Ollama retains the old loopback-only URL/key/model configuration; old .env files without a provider selector stay local when an Ollama model is set. There is no client provider URL/key field.

The [OpenRouter free route](https://openrouter.ai/docs/guides/routing/routers/free-router), [provider controls](https://openrouter.ai/docs/guides/routing/provider-selection) and optional [Ollama chat contract](https://docs.ollama.com/api/chat) define the non-streaming adapters. OpenRouter sends K-bounded excerpts/question/eligible memory/viewed-page number/recent chat off-device to its selected provider; its data policies/account settings apply and deny-data-collection routing is not a zero-retention guarantee. The UI discloses remote processing. Synthetic fetch tests verify the remote wire envelope, free-only configuration, server-only key, missing-key and quota behavior; these synthetic tests make no live call. A separate authorized one-request NVIDIA live smoke passed. The UI identifies NVIDIA versus OpenRouter and does not mislabel remote processing as local. Distinct safe categories cover 401/402 credentials, non-HTML 403 API permissions, HTML 403 gateway/access-path denial, 404 model availability and 429 quota; malformed/truncated JSON is withheld and private reasoning is never forwarded. The relay uses no tools, automatic model downloads or live test doubles. It limits body/response sizes, concurrent requests to one and provider time to 90 seconds; retries are explicit. Host/Origin checks and JSON-only POSTs restrict local browser access; errors/logs contain no prompts, excerpts, credentials or provider exception text. The local browser/IndexedDB is the trusted single-user authority. The relay revalidates envelopes but cannot independently authenticate browser-owned book state: it is **not a hosted multi-user authorization service**. Hosted use requires authenticated server-owned K/state and is out of scope. See [README](../README.md) for setup.

## Local book memory amendment (implemented, 2026-12-03)

**Confirmed:** the user selected retaining NVIDIA with local per-book memory instead of switching to hosted book-session storage. The existing Chat Completions integration constructs `messages` on every call; it has no provider conversation ID, file-store session or durable send-once book context. Existing extracted pages are already saved locally and reused. Model context is still assembled per request.

`Conversation.memory` is optional, so existing IndexedDB v3 records remain compatible. Each note contains its ID, original request identity, non-interpretive validated sentence and original supporting passages. `rememberTurn` checks book/instance/epoch and source/boundary validity; it updates notes and the last 100 turns together in the existing guarded `saveChatTurn` transaction. Memory is deduplicated and bounded to 200 notes / 200,000 serialized code points independently of retained chat. Unsupported/clarification/boundary answers and interpretations add no notes. Old persisted turns are not backfilled automatically. Clear-history creates a new empty conversation epoch, dropping all notes; extraction regeneration and book deletion delete the entire record.

`buildRequest` filters memory with the same book/instance/generation/epoch and conservative original-boundary gate as history, then checks its passage text against current raw extraction spans. Relevant supporting source windows are prioritized within the same 12-passage / 8,000-code-point budget. At most six notes / 3,000 serialized code points enter context, and each must reference a currently supplied original passage. Saved prose is quoted untrusted context, never independent factual evidence. Notes from an earlier, now-gated boundary cannot enter the model request. Lowering K hides the memory count immediately while the correction is pending. The viewed physical page is a separate optional request field, never an authorization boundary. Generic questions without lexical matches prioritize already-eligible windows on the viewed page. Query-only Latin/Persian consonant keys boost possible name-spelling matches after K clipping. Explicit passage selection remains first; the strongest question match and its neighbors precede memory so old notes cannot crowd out the current question. These keys do not establish aliases or rewrite sources. Summary sampling retains its spread across the prefix.

The UI shows a local eligible-note count and session explanation; remote privacy copy includes eligible notes and viewed-page number. Source lookup/navigation and PDF layout remain unchanged. The model sees short request-local aliases; the NVIDIA adapter constrains `response_format` to a strict required JSON schema with the current alias allowlist, rather than relying on `json_object` syntax alone; both relay and client resolve/validate answers against canonical original source spans. Format/schema/source/quote/truncation errors produce accurate bilingual answer-validation guidance and fixed-category CLI logging, without raw model output or private content. No automatic model-repair call is added.

**Verified:** focused synthetic tests cover serialization/restore and survival of chat truncation, duplicate/interpretation behavior, source mutation, isolation and K/epoch/generation gates, page context and alias rejection. One separate tiny synthetic live question through the revised relay returned HTTP 200 with kind answer and a validated canonical citation. **NOT TESTED:** actual IndexedDB browser restart/persistence/races and broad live-model quality. Source-linked notes are not an exhaustive whole-book summary or the planned Phase 4 character system. A subsequent repair, prompted by four schema rejections, adds required NVIDIA JSON-schema fields/aliases and normal name-clarification handling. Synthetic wire/retrieval tests pass. After the user restarted the existing proxy, two tiny UTF-8 Persian live fixtures using the Latin-name question returned HTTP 200: an explicit name alias produced an answer with a validated canonical citation, while an absent name produced a normal unsupported response. This verifies the strict schema on those requests, not the user's actual book question or broad transliteration/answer quality. The initial stopped-proxy/direct-403 failures are historical network diagnostics. See the current README diagnostic.

## Future hosted service architecture, not current local implementation

Retain a modular solo-developer direction if a server becomes necessary: React/TypeScript frontend, one FastAPI application, PostgreSQL, private object/file storage, a shared-codebase worker only for work that actually needs durability, and provider adapters. No microservices, vector database or extra queue are prerequisites. Choosing/configuring these services belongs to later authorized work; the local extractor needs none of them.

Potential future entities include authenticated owner, hosted book, immutable extraction revision, source passage, confirmation event, conversation turn, progressive character fact, scene, asset and usage/budget reservation. Owner checks must cover every file/source/job/history/cache/asset operation, not only library lists. Keep keys server-side, use private storage and TLS, minimize logs, and decide deletion/backup/provider retention before hosted storage; current explicit free-API submissions remain subject to the selected provider policies. The proposed 30-day backup expiry remains unresolved, not a local-storage promise.

Draft later API families could cover book upload/list/file/delete, reading-state view/confirm/correct, source resolution, companion requests, progressive characters, media preferences/assets and usage. They are not current endpoints. Confirm/correct must be separate from view saves; source access must enforce owner, extraction revision and `K`. Provider errors should use stable localization keys, not raw prompts or secret-bearing errors.

Phase 3 uses the minimal local relay described above. The FastAPI/PostgreSQL/worker stack remains a future hosted proposal, not a prerequisite or an implemented subsystem. One explicitly authorized live NVIDIA request using a tiny synthetic Persian passage returned HTTP 200 and a validated supplied citation/quote. This is not a corpus-quality, latency or spoiler-immunity result; no paid upgrade or deployment was performed. A later diagnostic reproduced HTML HTTP 403 for direct Node synthetic inference and public metadata, while Windows HTTP using its configured system proxy returned HTTP 200. The explicit remote-proxy fix then returned HTTP 200 through the updated relay for one synthetic Persian request, with a schema-valid clarification rather than a cited factual answer. This verifies transport/response handling; long-term provider access and the internal upstream blocking policy remain unresolved. See [README troubleshooting](../README.md#configure-the-companion-nvidia-hosted-api). HTML 403 is classified separately from API permission denial based on Content-Type; its body is canceled, never parsed/logged/forwarded, and the CLI logs only provider, status and category. Synthetic regressions verify both categories and body exclusion.

Later billed work needs transactional budget reservations, idempotency, bounded retries/cancellation, reconciliation of ambiguous provider outcomes and private caches keyed by owner/document/revision/boundary/model/prompt/policy. Cancelled calls can still cost money. Audio selection and actual generation must retain distinct provenance. None of that changes Phase 2's zero-provider local extraction.

Eventual deployment may use static frontend hosting, one API, one worker if needed, managed PostgreSQL/private object storage, authenticated sessions, migrations, backups and rollback. Region/access/pricing/retention remain unresolved. Source push is not deployment. The user prohibits Computer Use; use CLI evidence and report untested browser behavior honestly.
