# Sequential implementation roadmap

Status: **Phase 0 complete; Phase 1 implementation delivered with browser acceptance NOT TESTED, 2026-12-01**. Phases 2–7 remain planned and unimplemented. Current authorization covers finishing Phase 1 code/documentation only. Computer Use is prohibited by the user. Numeric criteria for future phases are proposed targets, not achieved benchmarks.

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

## Phase 2 — Text extraction, source mapping, and Persian OCR

**Dependencies:** working Phase 1 reader and local identity/progress model. Confirm storage/identity/retention choices before hosted access; keep loopback-only development identity until a real authentication scheme is configured.

**Small tasks:**

1. Introduce FastAPI, PostgreSQL and migrations, private filesystem storage adapter, owner authorization, and upload/file/progress contracts. Adopt local records only on matching byte identity and correct owner. Implement deletion, limits and negative ownership tests immediately.
2. Add one durable leased worker and jobs/attempts, stage status, cancellation, retry policy and crash recovery. Separate PDF reading readiness from text/OCR/index readiness.
3. Implement native per-page extraction with canonical code-point text, normalization reverse maps, immutable revision/source IDs, physical indexes and optional printed labels. Resolve citations to the original page; highlight only reliable boxes.
4. Classify native/scanned/mixed pages and quality. Implement Persian OCR candidate behind an adapter; render/deskew with recorded transforms, preserve region provenance and deduplicate native/OCR text. Keep bad pages readable but excluded from AI.
5. Introduce explicit contiguous-prefix confirmation, lower-boundary correction and boundary display before any AI use; navigation still writes `V` only. Build page-local lexical indexing and boundary-clipped eligible-text access. Add partial-page support only with verified mapping and conservative revision invalidation. These controls are planned here, not part of Phase 1.
6. Produce six-page native, scanned and mixed fixtures and golden page/span/box maps from the [original story](spoiler-policy.md); record extractor versions and quality results.

**Deliverables:** persisted private book/progress data; recoverable processing pipeline; evaluated Persian OCR path; immutable, navigable source references; authorized eligible-text interface; extraction report.

**Acceptance:** unsupported/corrupt/encrypted uploads receive explicit errors; scanned and mixed pages have distinct status and provenance. All source samples navigate to the correct physical page; printed labels never shift references. Proposed quality gate is normalized CER ≤1% native / ≤5% OCR for eligible pages with no critical name/revelation corruption. Poor pages are withheld from AI. Boundary clipping happens before passage ranking; no job can publish after book deletion.

**Verification:** extraction/mapping suite from the policy, including at least 30 source spans; yeh/kaf/half-space/code-point tests; skew/rotation/mixed regions; worker termination/retry/idempotency and upload bounds; owner A/B direct-file/job/source attacks; local-to-server progress migration; boundary correction concurrency and backup/deletion design review. Add at least three authorized real Persian PDFs before broad extraction claims. No model needed to verify eligible-prefix construction.

**Exclusions:** live companion answers, global book summaries, progressive biographies, images/audio generation, vector database, microservices and deployment. OCR quality must be demonstrated; listing `fas` support is insufficient.

## Phase 3 — Grounded reading companion

**Dependencies:** Phase 2 sources, quality gates, shared boundary enforcement, jobs, ownership and usage schema. Resolve language provider availability/privacy, explicit budget and live-call authorization before paid evaluation.

**Small tasks:**

1. Implement language adapter and test-only deterministic doubles, disabled live mode by default; add transactional usage reservation, idempotency and per-owner/concurrency limits.
2. Retrieve/rank only the allowed clipped prefix; build delimited evidence prompts with no full-book metadata/summary. Add structured brief/expand outputs, source allowlists, support checks and neutral abstention.
3. Add the marginal companion and source navigation, correct focus return, pending/cancel/retry states and Persian errors. Do not stream unvalidated partial answers initially.
4. Persist eligible conversation turns with source envelopes; implement read-time boundary checks for history, cache and job results. Lowering `K` creates fresh eligible context and immediately hides stale content.
5. Evaluate later revelations, partial spans, prompt injection, model priors, provider outage, usage and latency using the story matrix before enabling ordinary use.

**Deliverables:** concise Persian companion with navigable evidence, optional bounded expansion, private history/cache, usage report and reproducible grounding/spoiler evaluation.

**Acceptance:** default 1–3 short sentences, generally ≤80 Persian words; every factual book claim supported by eligible sources or withheld. Future-premise questions abstain without confirming the premise. Reading remains usable during provider timeout or budget exhaustion. Proposed brief-answer p95 ≤8 s on a declared setup; slower providers are reported, not disguised. No observed future leak in the release suite; never claim an absolute guarantee.

**Verification:** at least 40 Persian question/boundary cases, three live repetitions per case when authorized, claim-level human review; deterministic source/ownership suite; direct cache/history/source access after correction; same idempotency key twice; unknown provider outcome; provider failure and cold queue latency; at least 20-question cost reconciliation. Separate synthetic test results from live-model quality. Include famous-novel prior stress tests using authorized excerpts and report residual risk.

**Exclusions:** character memory subsystem, whole-book summarization, web tools, new media features, unbounded conversation, public launch and deployment.

## Phase 4 — Progressive character and story memory

**Dependencies:** Phase 3 grounded companion, authorized evidence envelopes and shared invalidation; Phase 2 reliable sources.

**Small tasks:** extract small source-backed facts from newly confirmed eligible text; record introduced names, ambiguous aliases and relationships without future disambiguation; compose current-boundary notes from eligible facts; add character panel and story recap action; support re-extraction/correction invalidation and deletion; evaluate contradiction/uncertainty without guessing.

**Deliverables:** progressive character notes, source-backed relationship snippets and brief story memory, all keyed by owner/book/revision and evidence envelope.

**Acceptance:** the sibling relationship in the fixture is absent before `(5,0)` and present with index-4 evidence afterward. Mother/arrival facts remain absent before `(6,0)`. Lowering `K` removes later names/relations from lists, prompts, suggestion text and direct API reads. Unknown identities are not inferred from global profiles. New facts do not rewrite old sources.

**Verification:** every boundary in the golden knowledge table; ambiguous-name/alias and contradictory-evidence cases; correction/reopen/cache races; source-level fact review; token/cost comparison against Phase 3 without whole-book memory; shared grounding/spoiler regressions.

**Exclusions:** omniscient biographies, graph database, cross-book identities, global relationship maps, illustrations/audio and deployment.

## Phase 5 — Scene illustrations

**Dependencies:** prior phases and shared scene/boundary context builder. Resolve image provider/privacy, explicit budget, model availability and asset-use rights; live calls require authorization.

**Small tasks:** define eligible scene intervals and stable context fingerprints; add independent illustration toggle and explicit request; implement image adapter/job and usage reservations; store private provenance-labeled outputs with source envelope; add desktop rail/mobile collapsible panel, bounded alt text and source navigation; cancel/discard stale scene/boundary results and respect reduced motion.

**Deliverables:** optional genuine generated scene images, source-linked metadata, accessible panel, failure/empty states, image fidelity/timing/cost report.

**Acceptance:** default off; no generation from merely opening an unread page; no future appearance/relationship assumptions in prompt or alt text. Source envelope ends at or before the scene cutoff `C = min(K,(V.pdf_page_index+1,0))`. No eligible scene means no image. Provider failure leaves reading functional. A result for an old scene or boundary never replaces the current one. Proposed image p95 ≤30 s; honest pending/cancel states remain if slower. All outputs say «تصویر تولیدشده با هوش مصنوعی».

**Verification:** inspect all scene prompt envelopes across story boundaries; at least 10 authorized live outputs reviewed for fidelity/spoiler cues; at least 20 navigation/correction race trials; offline/error/disabled cases; private-asset access tests; request/retry/cache cost accounting. Measure stable-view delay and PDF navigation while generation is running.

**Exclusions:** automatic paid generation per page, video, cover/character generation from whole-book descriptions, audio/music work and deployment. Test placeholders never appear as live generated images.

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
