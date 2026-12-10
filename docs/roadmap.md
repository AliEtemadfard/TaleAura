# Sequential implementation roadmap

**Confirmed settings amendment, implemented 2026-12-10:** [Models and connections](ai-settings.md) adds explicit Codex model choice and NVIDIA/free-only OpenRouter model/key setup within the existing local phases. It changes no story scope, image provider, billing or deployment. `check:settings` and extended `check:codex` cover persistence, routing, privacy and model compatibility gates synthetically; browser use and arbitrary newly selected live models remain **NOT TESTED**.

**Confirmed connection correction, implemented 2026-12-10:** the user approved available CLI Luna `gpt-5.6-luna`; the earlier exact CLI pin is superseded. One-click connection, saved-login reuse and distinct auth/catalog readiness states address sign-in friction without changing phase scope or story logic. Synthetic checks cover the new flow; live generation and browser acceptance remain **NOT TESTED**. See [current verification](codex-cli.md).

**Confirmed usage visibility, implemented 2026-12-10:** the [library AI usage panel](ai-usage.md) shows reported local tokens/cost and available Codex account usage without inference, billing changes or phase expansion. Synthetic accounting/metadata-timeout regressions pass; live account reporting and browser presentation remain **NOT TESTED**.

**Confirmed unified CLI amendment, implemented 2026-12-10:** [Codex CLI](codex-cli.md) supplies existing Luna text and native images with one settings choice/login. This is a provider change within current phases, without expanding story logic, audio, billing or deployment. Existing direct text-only/external-image modes remain explicit alternatives. Synthetic pipeline tests and installed-CLI metadata checks pass. A later real cover attempt produced valid 1254-square PNGs that the former 1024-only gate rejected; bounded native-size validation is now repaired for covers/scenes and checked synthetically. Repaired browser delivery, sign-in interaction and general live quality remain **NOT TESTED**.

**Confirmed provider amendment, implemented 2026-12-09:** optional [ChatGPT plan login with fixed GPT-6 Luna](chatgpt.md) is available in settings for existing companion, cover-brief and scene-plan work. Medium answer/scene and low cover-brief reasoning are implementation choices. No phase or story decision changes. Images retain their selected Cloudflare/NVIDIA provider because subscription inference currently cannot generate them. Synthetic OAuth/transport/pipeline tests and existing checks pass; live login/model quality and browser acceptance are **NOT TESTED**. No billing upgrade or deployment is included.

Status: **Phases 1–3 implemented, 2026-12-02; cover-only whole-book exception implemented, 2026-12-05**. Phase 3 uses bounded lexical retrieval, explicit confirmation/correction, per-book chat and a loopback relay with the selected NVIDIA model, free-only OpenRouter and optional Ollama. Current authorization includes the confirmed local book-memory and separate whole-book AI cover amendments; the cover log is a local content-debug exception. One authorized NVIDIA synthetic live smoke passed; no paid upgrade or deployment; browser acceptance/live-model quality remain **NOT TESTED**. Accessible-text PDFs only; no OCR or Phase 2A/2B split. Computer Use is prohibited.

**Verified provider transport repair (2026-12-03):** direct Node requests reproduced HTML HTTP 403; Windows HTTP via its existing system proxy reached public metadata with HTTP 200. The relay now supports explicit server-only `TALEAURA_HTTPS_PROXY` using Undici 6, leaving local traffic direct and fixed provider/model restrictions intact. One updated-relay synthetic request returned HTTP 200 with a schema-valid clarification. Focused synthetic checks cover proxy routing/privacy/failure handling. Long-term provider availability and live answer quality remain **Unresolved / NOT TESTED**. No fallback or automatic transport retry is introduced; the separately authorized 2026-12-05 relevance-correction path is described below. See [access diagnostic](../README.md#configure-the-companion-nvidia-hosted-api).

Common contracts: [product](product.md), [design](design.md), [architecture](architecture.md), [shared spoiler policy and evaluation](spoiler-policy.md). `V` is viewing position, `K` the active confirmed boundary, `F` the historical maximum; no phase may substitute `V/F` for `K`. Stable sources use document hash, immutable extraction revision, 0-based PDF page index, code-point spans, and boxes where reliable. Printed labels are display metadata.

## Phase 0 — Product definition and design

**Dependencies:** supplied request; inspection of the existing workspace and applicable instructions.

**Tasks:** inspect files/instructions; distinguish confirmed requirements/proposals/open questions; specify literary visual system and Persian interactions; define stack, sources, ownership, jobs, budgets; define shared spoiler policy and original story fixture; sequence implementation; verify document agreement and links.

**Deliverables:** README, AGENTS, product, design, architecture, spoiler policy, and this roadmap. Existing workspace was empty; no stack or project decision needed migration.

**Acceptance:** all requested topics have an explicit home; confirmation and navigation are separate; media provenance is honest; unknown provider/budget/hosting decisions remain labeled. All internal file links resolve; there is one consistent phase order.

**Verification:** repository inventory; Markdown local-link checks; required document/topic checks; manual cross-document terminology and scope review; token contrast calculations. These are documentation checks only. Runtime, model, OCR, browser, visual accessibility, performance and deployment verification are NOT TESTED.

**Exclusions:** feature code, framework scaffolds, package installation, paid API calls, live generation, infrastructure creation and deployment.

## Phase 1 — Persian PDF reader with bilingual interface

**Dependencies:** completed Phase 0, explicit Phase 1 implementation request, Node/npm and an original/authorized fixture. No backend, account or provider is needed. The later user amendments supersede the original Persian-only UI and Phase 1 boundary-control proposals.

**Small tasks and implementation status:**

1. **P1.1 implemented:** React/TypeScript + Vite + PDF.js, actual original-page canvas rendering, bundled worker, local CMaps/standard fonts/WASM. Dependencies and notices are pinned/preserved.
2. **Implemented:** file picker, local library with filenames/page counts/last viewing page, open and confirmed removal; 50 MiB/1,000-page limits, PDF header/parser checks and localized invalid/password/render/storage failures. Scanned pages render visually without OCR.
3. **Implemented:** original PDF blobs and metadata in IndexedDB, SHA-256 duplicate identity, same-browser view/zoom restoration and save retry. New records have separate `K/F` at `(0,0)`; view writes leave them unchanged. No confirmation/correction controls in this phase.
4. **Implemented:** Persian default RTL and English LTR, persistent language choice, centralized translation keys, localized counts/errors/accessible labels, mixed-direction filenames. Switching language keeps the reader keyed to the same book.
5. **Implemented:** previous/next, direct page entry accepting three digit sets, fit-to-width, bounded proportional zoom, return to library, warm paper/green styling, licensed Vazirmatn, responsive CSS, focus/reduced-motion styles and resource cleanup. Narrow fit zoom-out and premature saving-status behavior were corrected during source review.
6. **Implemented:** actual setup/run/build documentation and synchronized product/design/architecture/policy. No test framework or extra services were introduced.

**Deliverables:** local reader code under `apps/web`, root npm scripts/lockfile, PDF asset-preparation script, original six-page Persian text PDF with fixture notes, and updated planning documents. Full browser evidence is not part of the verified output yet.

**Acceptance criteria:** library import/open/remove; real original-page reading with bounded page controls; last rendered view/zoom restored on reopening; persistent Persian/English switch without losing book/page; helpful storage/render errors; comfortable mobile/desktop layout; navigation changes `V` only. These behaviors are implemented in source, but full runtime acceptance is **NOT TESTED**. Fit-to-page, PDF text extraction and boundary controls are outside the amended phase scope.

**Verification performed:** production build including TypeScript checking passes; output includes worker/fonts/PDF resources/license notices. Source review confirms separate `V/K/F` writes and centralized bilingual strings. The Persian empty library was previously visually inspected in Chrome; all six fixture pages were independently rendered and reviewed. Local Markdown links and document consistency are checked without UI automation. Build success and independent PDF rendering do not establish the browser journey.

**Remaining verification:** one manual browser session to import/open the original fixture, navigate/direct-jump/zoom/return, reload/reopen at the saved page, switch languages while reading, inspect a mobile-sized layout, and remove the disposable entry. Storage-failure UI and actual browser-restart persistence also remain **NOT TESTED**. Earlier automation stopped because the browser URL could not be verified; the current user instruction prohibits Computer Use, so no UI automation will be retried. No further Phase 1 feature implementation is planned unless verification exposes a defect.

**Exclusions:** backend/authentication, server upload/cloud sync, extraction/OCR/embeddings, AI/character/media features or their placeholder controls, knowledge-boundary UI, analytics/billing, PWA/offline-installation guarantees, deployment, paid APIs and an extensive test suite.

## Phase 2 - Local Persian text extraction and source mapping

**Dependencies:** Phase 1 PDF.js reader/IndexedDB library, confirmed accessible-text PDFs, existing original Persian fixture. No backend, provider or new dependency is needed.

**Small tasks and delivered behavior:**

1. Preserve original PDF.js items, item indexes/direction/font/transforms/dimensions, page view box/rotation and optional page-label catalog entries. Build ordinary single-column Persian reading order without reversing strings.
2. Assemble ordered raw text and paragraph-like blocks, retaining synthetic separators, stable item/block IDs and code-point source spans. Keep cross-page neighbor indexes explicit; no block crosses pages.
3. Store separate normalized text, conservatively mapping Yeh/Kaf, Arabic presentation forms and whitespace. Preserve punctuation, diacritics, paragraph breaks and ZWNJ, with explicit length-changing normalization maps.
4. Upgrade IndexedDB non-destructively from version 1 to 2; retain PDFs/preferences/progress, add book-instance epochs and extraction manifest/page stores. Publish completed pages atomically, reuse/resume results and regenerate stale versions.
5. Process one page at a time with yields/current-page priority. Record failures and offer retry. Guard writes with book-instance/generation identity so deletion/regeneration invalidates old sessions. Keep V/K/F independent.
6. Add a compact bilingual Book text panel below the PDF: progress, raw/normalized modes, page-level sources, retry and regeneration. No exact highlight claim or AI placeholder.
7. Update connected documents, run the focused CLI fixture check and one production build, review/stage explicit files and publish to TaleAura/main with remote-SHA verification.

**Deliverables:** extraction/mapping module, local incremental coordinator, IndexedDB migration/guards, bilingual panel/styles, one focused CLI utility and synchronized documentation. Existing PDF bytes and fixture are unchanged; no extracted book data is committed.

**Acceptance:** source identity includes document hash, extraction/schema/engine versions, generation, physical page index and stable item/block IDs. Normalized offsets never stand in for raw offsets. Completed pages are persisted/reused, unfinished work can resume, and deletion invalidates stale sessions. Text inspection/source jumps and completion do not update K/F. Empty/failed pages have honest localized states; the original PDF stays primary.

**Verification performed:** `npm run check:extraction` passes on one original Persian PDF: 6 pages, 16 blocks, 45 mapped items. It checks known text/page association, stable IDs, preserved items/coordinates and length-changing normalization. `npm run build` passes including type checking. Local links, scope consistency, publication inventory and private-data exclusions are reviewed.

**NOT TESTED:** browser rendering/interaction, panel mobile/desktop layouts, IndexedDB upgrade/persistence/resume/deletion races, cross-tab behavior and responsiveness. CLI checks do not establish these. No UI automation or broad regression framework is introduced.

**Exclusions:** OCR/scanned-document processing, Phase 2A/2B split, backend/authentication/cloud storage, complex jobs, embeddings/retrieval, providers/paid calls, companion/character/media generation, knowledge controls, deployment and exhaustive compatibility testing.

## Phase 3 — Grounded reading companion

**Dependencies:** existing PDF.js reader, Phase 2 source maps/normalizer and IndexedDB. The explicit Phase 3 request supersedes the former Phase 2-only authorization and earlier broad Phase 3 evaluation proposal. No new framework, hosted database or paid API is required.

**Implemented:**

1. Explicit contiguous-prefix whole-page confirmation and correction, preserving V and historical F. Revision-checked writes; conservative failure handling and cross-tab notification hints.
2. Storage reads restricted to the active book/generation and pages at/before K; raw partial-page clipping before lexical ranking. Stable window IDs/raw offsets, nearby context and 8,000-code-point evidence budget. Selection cannot override K.
3. Configurable NVIDIA Nemotron-3.5-Super-VL-120B-A12B API (default, exact selected model), optional OpenRouter free-only API or Ollama via a minimal Node loopback relay and existing Vite proxy. Remote submissions disclose bounded excerpt sharing; no paid-model fallback is accepted. Credentials stay server-only; configuration missing is honest, no mock answers in the product. One concurrent request and a shared timeout; up to two relevance-correction calls are authorized, while other failures retain intentional retry and paid fallback stays disabled.
4. Companion with Persian-default responses, explicit English requests, centralized bilingual UI, summaries/explanations/character/relationship questions, quoted evidence and validated clickable PDF/printed-label references. Summary coverage is explicit.
5. IndexedDB v3 ordinary per-book chat (100 turns), bounded eligible recent history, stale-delivery rejection, generation/clear/deletion epochs and read-time history/citation gates. Lowering K excludes whole later turns from both display and new prompts.
6. Confirmed 2026-12-03 amendment: retain NVIDIA and save bounded source-linked book memory locally, independently of the 100-turn cap. Reuse only eligible source-checked notes with their original evidence; include viewed-page context and explicit companion instructions per call. Show local memory status; clear history/memory together. Short model source aliases map back to canonical spans; answer-validation errors distinguish safe internal categories. This is not hosted provider memory or a whole-book upload.
7. Response-shape repair: required NVIDIA JSON schema and current source-ID enum, normal unknown-name clarification, and query-only Latin/Persian name ranking after K clipping. Preserve top question matches ahead of memory. Synthetic schema/HTTP/retrieval checks pass. After proxy restart, two live UTF-8 Persian synthetic name-question fixtures returned HTTP 200: a sourced answer for an explicit alias and a normal unsupported response for an absent name. The actual user-book question, browser interaction and broad model/transliteration quality remain NOT TESTED.
8. Confirmed revised 2026-12-05 policy: replace shared exact-quotation rejection with permissive overall quote/word/name overlap. Cap context/history/memory/delivery by min(K, viewed-page end), without altering K/F. Recover real excerpts from any eligible source; omit unfound quote text and repair source attachments. Retry no-overlap output at most twice. Source/shape, ownership and cancellation gates remain, but this is no longer a claim-level citation contract or semantic-truth guarantee. See [current policy](../README.md#response-overlap-and-page-ceiling).

**Verification:** production build including type checking; focused `check:dev` startup/readiness/reuse/cleanup without model calls; original six-page `check:extraction`; focused `check:companion` synthetic fixtures/provider doubles for K clipping (including a mid-block Unicode span), V/F independence, other-book isolation, backward history gating, source/quote allowlists, deferred book/boundary/generation/clear/deletion races and actual HTTP relay missing-configuration/origin handling. Synthetic remote-fetch tests cover the OpenRouter wire envelope, free-only IDs/zero price caps, server-only key and quota error mapping. Synthetic tests use no live provider; a separate one-request NVIDIA smoke passed with HTTP 200 and validated citation/quote. A separate tiny synthetic live question with the revised session prompt and short source aliases returned HTTP 200 with kind answer and a validated canonical citation. No paid upgrade or broad test framework.

**Limitations / NOT TESTED:** browser rendering/interaction, Persian/English RTL/LTR, citation focus/navigation, IndexedDB migration/persistence and cross-tab races; live model quality, semantic entailment, model-prior spoilers and latency. Citation/quote validation proves provenance, not factual entailment. Lexical retrieval and sampling can miss relevant passages; extraction layout limitations carry through. The loopback relay is single-user only, without hosted authentication or independent server-owned K. Proposed historical p95/cost targets are not measurements.

**Exclusions:** OCR, embeddings/vector databases, backend book upload/storage/authentication, Phase 4 autonomous character/relationship extraction and comprehensive story memory, agents, images/audio/translation learning, live paid generation, production deployment and Phases 4–7 implementation. Larger live/human quality and hosted-ownership gates remain future release requirements, not prerequisites silently claimed as passed.

**Confirmed private-debug amendment, implemented 2026-12-03:** opt-in `TALEAURA_DEBUG_LOG=1` records correlated model inputs, bounded provider responses including rejected answers, validation outcomes and client-reported DOM text in ignored `.local/companion-debug.jsonl`. Credentials/reasoning are redacted; default logging remains non-content, and the journal never becomes grounded context. Synthetic local HTTP/file checks pass; actual browser reports remain NOT TESTED. Debug logging itself adds no inference or hosted logging; the 2026-12-05 relevance-correction amendment below permits bounded additional calls. See [debug logging](../README.md#private-companion-debug-log).

**Phase 3 amendment, implemented 2026-12-05:** the revised user policy replaces strict quote validation with whole-answer overlap and a viewed-page ceiling within K. Synthetic checks cover flexible multi-source answers, paraphrases, unrelated/generic rejection, weak translated-name hints, conservative memory, rewind/history/delivery gates, original evidence and two bounded relevance repairs. The metadata-only `.local/companion-usage.json` retains all attempts/reported costs, including unknown amounts, independently of debugging. The local browser can recheck its complete available eligible prefix; remote context remains bounded. Browser behavior, live revised-model quality, semantic truth and large-prefix responsiveness remain NOT TESTED. These are Phase 3 changes, with no paid fallback or Phase 4 subsystem. See [policy](../README.md#response-overlap-and-page-ceiling) and [usage](../README.md#local-llm-usage-and-cost).

## Phase 3 UI refinement (implemented, 2026-12-05)

**Confirmed:** redesign the library/reading experience and make the companion available on demand, with explanations shown when useful. **Implemented design choices:** neutral decorative book covers, continuation/search/sort, a quiet original-page workspace, compact navigation/display controls, a collapsible companion rail (stacked on smaller screens), contextual range/privacy/memory guidance, source-passage opening, request stopping and Ctrl/Command+Enter submission. The original PDF, explicit K boundary, selected provider and per-book persistence contracts remain. That redesign added no Phase 4/media feature; the later 2026-12-06 scene amendment below does.

**Verified:** production build/type checking, authorized extraction fixture and synthetic companion/provider-boundary checks. Browser visual quality, focus/scroll/keyboard/touch interaction, RTL/LTR, responsiveness and IndexedDB remain **NOT TESTED**. No live model call, dependency or deployment. See [design](design.md#reader-first-redesign-implemented-2026-12-05).

## Phase 4 — Progressive character and story memory

**Confirmed scoped amendment, implemented 2026-12-06:** [visual-continuity memory](reading-scenes.md) stores source-backed first character/place descriptions during explicit eligible scene requests. It does not implement the broader autonomous factual/relationship system proposed below. Those remaining Phase 4 tasks and human evaluation gates are still future work.

**Separate confirmed amendment, implemented 2026-12-05:** generation of a library cover may use bounded text sampled from across the whole book, independent of K/V and with a spoiler notice. This is not Phase 4 progressive memory and its summary/artwork never feed that memory or companion. The 2026-12-06 provider amendment adds Cloudflare Workers AI FLUX.2 klein 4B on Workers Free, preserving NVIDIA brief generation and explicit legacy NVIDIA image selection. The later concise-brief amendment replaces the detailed plot with a maximum 280-character synopsis and a short image prompt (at most 1,600 Unicode characters), without changing source sampling or spoiler permission; revised-prompt live behavior, regional reliability and browser behavior remain NOT TESTED. See [setup](image-provider.md). Prompt monitoring uses the separately requested private `.local/cover-debug.jsonl`; see [cover behavior](../README.md#ai-book-covers).

**Dependencies:** Phase 3 grounded companion, authorized evidence envelopes and shared invalidation; Phase 2 reliable sources.

**Small tasks:** extract small source-backed facts from newly confirmed eligible text; record introduced names, ambiguous aliases and relationships without future disambiguation; compose current-boundary notes from eligible facts; add character panel and story recap action; support re-extraction/correction invalidation and deletion; evaluate contradiction/uncertainty without guessing.

**Deliverables:** progressive character notes, source-backed relationship snippets and brief story memory, all keyed by owner/book/revision and evidence envelope.

**Acceptance:** the sibling relationship in the fixture is absent before `(5,0)` and present with index-4 evidence afterward. Mother/arrival facts remain absent before `(6,0)`. Lowering `K` removes later names/relations from lists, prompts, suggestion text and direct API reads. Unknown identities are not inferred from global profiles. New facts do not rewrite old sources.

**Verification:** every boundary in the golden knowledge table; ambiguous-name/alias and contradictory-evidence cases; correction/reopen/cache races; source-level fact review; token/cost comparison against Phase 3 without whole-book memory; shared grounding/spoiler regressions.

**Exclusions:** omniscient biographies, graph database, cross-book identities, global relationship maps, scene illustrations/audio and deployment. The separate whole-book cover exception does not authorize these features.

## Phase 5 — Scene illustrations

**Confirmed local implementation and validation repair, 2026-12-06:** explicit scene requests use the existing NVIDIA planner and selected image adapter; LLM generate/reuse decisions, local visual anchors, a reader gallery, K/view/epoch/lease guarded image storage and independent image usage/allowance estimates are implemented. Optional PDF quote/note defects are repaired or omitted; legacy none becomes eligible reuse or a labeled artistic first image. Synthetic provider/storage-guard regressions pass, and one real original-synthetic NVIDIA/Cloudflare scene request decoded as a 1024-square JPEG. The [scene contract](reading-scenes.md) records evidence and limits. Actual user-book/browser storage/rendering/cross-tab behavior, broad live fidelity/latency and the broader live/human acceptance gates below remain **NOT TESTED**. No paid upgrade, audio or deployment is included; the following phase-wide targets are not claimed complete.

**Dependencies:** prior phases and shared scene/boundary context builder. Resolve image provider/privacy, explicit budget, model availability and asset-use rights; live calls require authorization.

**Small tasks:** define eligible scene intervals and stable context fingerprints; add independent illustration toggle and explicit request; implement image adapter/job and usage reservations; store private provenance-labeled outputs with source envelope; add desktop rail/mobile collapsible panel, bounded alt text and source navigation; cancel/discard stale scene/boundary results and respect reduced motion.

**Deliverables:** optional genuine generated scene images, source-linked metadata, accessible panel, failure/empty states, image fidelity/timing/cost report.

**Acceptance:** default off; no generation from merely opening an unread page; no future appearance/relationship assumptions in prompt or alt text. Source envelope ends at or before the scene cutoff `C = min(K,(V.pdf_page_index+1,0))`. No eligible text means no image; an unclear eligible setting can yield a labeled artistic interpretation on explicit request. Provider failure leaves reading functional. A result for an old scene or boundary never replaces the current one. Proposed image p95 ≤30 s; honest pending/cancel states remain if slower. All outputs say «تصویر تولیدشده با هوش مصنوعی».

**Verification:** inspect all scene prompt envelopes across story boundaries; at least 10 authorized live outputs reviewed for fidelity/spoiler cues; at least 20 navigation/correction race trials; offline/error/disabled cases; private-asset access tests; request/retry/cache cost accounting. Measure stable-view delay and PDF navigation while generation is running.

**Exclusions:** automatic paid scene generation per page, video, character generation from whole-book descriptions, library-cover changes to the original PDF, audio/music work and deployment. Whole-book library covers are the separately authorized feature above. Test placeholders never appear as live generated images.

## Phase 6 — Adaptive audio, then dedicated music generation

**Dependencies:** shared eligible scenes and media delivery protections from Phase 5; independent audio preferences from the reader; licensed catalog and user-gesture playback. Audio does not depend on image content or require illustration enablement. Resolve music provider, licensing/privacy, bounded duration and approved budget before 6b.

**6a small tasks:** choose a small licensed prerecorded ambient/music catalog; record rights/attribution; map only eligible scene context to gentle mood/tags; add play/pause/mute/volume and independent toggle; stable-view debounce, user-controlled crossfade and reduced-motion behavior; silence/no-scene fallback; immediate pause and stale-selection rejection; measure timing and catalog selection cost separately.

**6b small tasks (only after 6a passes):** implement dedicated music-provider adapter; explicit bounded generation request; duration/quota reservation, cancellation and charge reconciliation; private generated audio with source/context fingerprint and truthful provenance; evaluate musical disruption, latency, rights and spoiler cues. Keep unavailable generation visibly unavailable rather than substituting selected music under a generated label.

**Deliverables:** first, context-aware selected/prerecorded audio; later, separately labeled genuine music generation, each with usage/latency/rights evidence and independent feature enablement.

**Acceptance:** no playback without a user gesture and enabled audio; reloading stays silent; turning off audio stops playback immediately without changing illustration preference. Mood/description does not reveal future events. Selected and prerecorded assets say so. No scene/safe context means silence. Proposed cached selected-audio readiness p95 ≤1 s after stable-view selection; no forced cut or volume jump. 6b has a separately benchmarked latency target and is not labeled complete without real authorized provider output.

**Verification:** all four toggle combinations; mobile browser gesture restrictions; pause/mute/session reload; hidden-tab and book-switch behavior; at least 10 audio transitions reviewed and timed; 20 race trials with boundary/scene changes; catalog rights inspection; usage reconciliation for selection versus generated seconds; shared spoiler regression. Generation delay is measured separately from audio transition/crossfade. No dedicated-music speed claim before provider measurement.

**Exclusions:** narration/TTS, perpetual automatic paid soundtrack generation, loud effects, unauthorized music reuse, production rollout and claims that selected tracks were dynamically generated.

## Phase 7 — Reliability, deployment, documentation, and portfolio presentation

**Dependencies:** previous feature gates, identity/retention/provider-region decisions, approved hosting/budget and separate deployment authorization. Reliability/security work begins with each feature; this phase consolidates release evidence.

**Small tasks:** reproduce clean local setup and publish verified commands; finalize real authentication/recovery and owner isolation; migration/backup/restore/deletion drills; provider/key rotation and operational monitoring; queue recovery, rate-limit and bounded-load testing; offline/storage failure matrix; accessibility and device review; license/retention review; create deployment/rollback plan and staged environment; deploy only when authorized; write honest portfolio walkthrough and evaluation report using original/authorized content.

**Deliverables:** reproducible repository, operational runbook, measured evaluation reports and limitations, licensed demonstration data, truthful screenshots/video, and an authorized verified deployment if requested. No placeholder/demo result is presented as live AI.

**Acceptance:** clean-machine setup works using documented commands; backups restore; deletion prevents immediate access and follows disclosed backup expiry; cross-owner tests pass for every resource; original-page reading survives AI outages; keyboard/RTL/mobile journeys pass; measured latency/cost and known quality gaps are published. All deterministic boundary gates pass and no observed spoiler failure remains in the release suite. Hosting region/provider access is verified for intended users. Remote success is claimed only after actual checks.

**Verification:** complete story suite plus authorized real PDF matrix, screen-reader/keyboard/zoom/reduced-motion review, secret exposure and direct-object authorization checks, worker-kill/provider-timeout/storage-full tests, migration rollback/restore rehearsal, user deletion, approved load and cost tests, deployed smoke checks if deployment is authorized. Distinguish tests run locally from remotely and synthetic providers from real integrations.

**Exclusions:** social/public bookstore features, microservice expansion without measured need, unapproved paid load, publication of copyrighted uploaded books, and any production action without authorization.

## Phase exit reporting

For every future phase, report changed files, implemented behavior, test evidence, untested limitations, usage/cost if any, unresolved decisions and the next small task. A documentation checkbox cannot substitute for a runtime gate. A successful sample does not establish optimal quality, universal spoiler protection, or production readiness.
