# Technical architecture

Status: **Phase 1 frontend implemented; later backend/AI architecture proposed**. React/TypeScript, Vite, PDF.js, pinned npm dependencies and IndexedDB exist. No backend, remote storage, API, worker service or deployment exists. Production build passes; the full browser acceptance journey remains **NOT TESTED**. [Product](product.md) owns scope; [spoiler policy](spoiler-policy.md) owns knowledge authorization; [roadmap](roadmap.md) owns sequencing.

## Implemented local layer

- Root npm scripts run the frontend in `apps/web`; `build` includes type checking. [README](../README.md) contains the actual commands and runtime requirement. This phase uses no backend service or environment secret.
- `App.tsx` owns library/import/delete/settings/language state. `Reader.tsx` loads one PDF, renders one original page and cleans up render/document tasks on changes or unmount. `pdf.ts` configures PDF.js and validates imports; `storage.ts` owns IndexedDB transactions; `i18n.ts` centralizes stable translation keys. CSS uses logical properties and responsive breakpoints.
- IndexedDB database `ai-book`, version 1, has `books` metadata records, `pdfs` blobs keyed by exact-byte SHA-256, and `preferences` including language. Listing the library does not read all PDF binaries. Import/removal commits metadata and bytes atomically; view saving reads the latest record and changes `V` only. Success is shown after transaction completion. No PDF bytes use localStorage.
- Phase 1 `V` stores the 0-based page and fit/zoom mode; viewport scrolling is not persisted. `K/F` are separate page/offset objects initialized to `(0,0)`, with boundary revision zero. There are no confirmation controls. The future richer schema below is not the current database implementation.
- Language defaults to Persian RTL; English LTR persists separately from book data. The reader is keyed by book identity, not language. Counts use locale formatting; filenames are bidi-isolated and direct page entry accepts Persian/Arabic/Latin digits.
- PDF.js's worker is emitted as a Vite asset. A dev/build pre-script copies package CMaps, standard fonts and WASM under `/pdfjs/`, and font/PDF.js license notices under `/licenses/`. All PDF resources are served locally. PDF evaluation/XFA are disabled; no app text-extraction or OCR pipeline is included.
- Limits are 50 MiB, 1,000 pages, one rendered page and a bounded backing canvas. Storage is origin/profile/device-specific and can be evicted. Reload returns to the library; opening a book restores its last successfully rendered page/zoom. App code is not service-worker cached, so a stopped local server prevents reopening the app.

## Baseline and tradeoffs

| Component | Proposed responsibility | Tradeoff / alternative |
| --- | --- | --- |
| React + TypeScript | Implemented bilingual library/reader; future jobs and panels | Vite is the selected build tool with pinned npm dependencies. A private client SPA needs no public SEO/SSR. |
| PDF.js browser renderer | Original page rendering, viewport transforms, optional text layer, source navigation | More control than browser PDF embeds, with worker/memory/accessibility complexity. Use a maintained pinned version and verify with real Persian PDFs. |
| FastAPI modular backend | Owner authorization, uploads/downloads, progress, sources, job orchestration, provider-facing endpoints | One API process and shared application modules. No separate AI microservice. |
| PostgreSQL | Users, books, immutable extraction revisions, source records, progress, jobs, usage, derived facts | One database initially; no vector database or Redis prerequisite. Persian lexical retrieval needs evaluation. |
| File/object storage adapter | Original PDFs, page extraction artifacts, private generated assets | Local directory outside public static paths for development, private object storage for hosting. DB holds keys/metadata, not PDF byte blobs. |
| Separate background worker | Inspection, extraction, OCR, indexing, LLM requests and media calls | Same Python codebase/database, separate process. Durable jobs isolate slow/failing work; more operational work than request-local tasks. |
| Provider adapters | Language, image, later music, plus optional OCR adapter | Keep provider credentials, capability flags, limits, retries, provenance, and usage reporting behind server interfaces. No provider selected yet. |

The [PDF.js API reference](https://mozilla.github.io/pdf.js/api/draft/api.js.html) documents page access, text content, viewports, and page labels. These support the proposed renderer/source integration; they do not guarantee Persian extraction quality or accessible reading order. Its page API uses 1-based page numbers; application storage uses 0-based indexes and converts at the renderer boundary.

FastAPI documents [request background tasks and the caveat for heavier work](https://fastapi.tiangolo.com/tutorial/background-tasks/). Proposed durable OCR/generation jobs use the separate worker rather than relying on request-process background execution surviving restarts. Begin with a PostgreSQL-backed leased queue; evaluate a dedicated queue only if measured contention/throughput requires it.

## Responsibilities and flow

1. **Phase 1 local path:** the browser validates a selected PDF sufficiently to open it safely, computes its byte identity, and renders original pages. IndexedDB stores the PDF and `V/K/F` in one browser, subject to quota/eviction. No upload or server account is required for this first slice. Failure to store the PDF is explicit; never claim it will reopen after eviction.
2. **Phase 2 upload path:** authenticated browser uploads bounded PDF bytes; API streams to staging, records a private book/job, and returns a receipt. A worker validates document limits in a constrained process and atomically publishes readable storage. The browser may continue rendering its local copy while this runs. Upload completion, reading readiness, and AI readiness are distinct.
3. **Extraction path:** worker classifies pages, extracts native text/boxes, applies OCR only where needed, builds canonical page text and normalized search text with reversible maps, evaluates quality, and publishes an immutable revision. Bad pages are excluded from AI, not from PDF reading. Indexing uses page-local content, never a full-book summary for reader-facing use.
4. **Companion path:** API resolves owner/book and active boundary, enqueues an idempotent request; worker builds the allowed prefix before retrieval/ranking, clips intersecting spans, fetches only eligible history/facts, and calls the language adapter with bounded evidence. Structured outputs pass grounding/source checks before persistence. API reauthorizes against the current boundary on every read/delivery. Polling is the initial transport; streaming is deferred until partial-output safety can be evaluated.
5. **Media path:** a deterministic scene selector picks an eligible confirmed scene; a shared boundary-aware context builder creates a small prompt. Illustration is explicitly requested; selected audio uses licensed catalog tags before a dedicated music adapter is introduced. Generation never blocks PDF navigation. Artifacts remain private and provisional until source/boundary/scene checks pass.
6. **Progress path:** navigation writes `V`; explicit confirmation or correction writes `K` separately. `F` changes only through confirmed progress. Phase 2 atomically adopts a local book/progress only after byte identity and owner authorization match; otherwise it creates a fresh record. No cross-user auto-adoption.

## Proposed repository structure

Current files include `apps/web/src`, its Vite/TypeScript configuration, root package/lock files, `scripts/prepare-assets.mjs`, the original PDF fixture and planning documents. The following diagram describes the longer-term structure: backend, contracts, e2e/evaluation directories and infrastructure remain unimplemented.

```text
apps/
  web/                 React/TypeScript, reader, RTL components, local storage
services/
  backend/
    app/
      api/             HTTP contracts and session/owner enforcement
      domain/          books, progress, boundaries, sources, facts, media policy
      processing/      extraction, normalization maps, OCR, quality, indexing
      providers/       language, image, music interfaces and implementations
      storage/         local/object adapters
      jobs/            queue, leases, cancellation, worker entry point
      persistence/     models and migrations
    tests/             backend behavioral/integration tests
contracts/             versioned HTTP schema exported from backend when available
tests/
  fixtures/            original/authorized Persian PDFs and golden source maps
  e2e/                 reader and cross-feature journeys
  evaluations/         grounding, leakage, extraction, latency, cost reports
infra/                 later local services and deployment definitions
docs/                  current specifications and later operational evidence
```

For future backend work, keep one Python project for API/worker and shared policy modules. The frontend now uses npm with a lockfile; there is no migration or container command. Do not scaffold future directories merely to match the diagram.

## Document identity and stable sources

- `document_id`: SHA-256 of exact original PDF bytes. Do not normalize/repair bytes before hashing. Replacement bytes yield a new identity. Expose opaque per-owner book IDs externally; hashes are not authorization tokens or public cross-user existence checks.
- `book_id`: owner-specific library record. Two owners may have identical byte hashes, but no cross-owner deduplication/caching is proposed initially.
- `extraction_revision_id`: immutable revision recording extractor/OCR versions, configuration, normalization version, page text, and quality. Reprocessing creates a new revision; old references resolve against old stored artifacts or explicitly expire after deletion. Never silently reinterpret offsets under a new revision.
- `pdf_page_index`: 0-based physical index, authoritative for navigation and ordering. `printed_page_label`: optional exact display string, possibly Persian numerals, repeated, Roman, missing, or erroneous. Display physical number as index + 1 and label separately. Printed labels never determine order.
- A text reference contains `{document_id, extraction_revision_id, pdf_page_index, span_start, span_end, boxes?}`. Spans are half-open offsets into immutable canonical page text, counted in **Unicode code points**, not bytes or JavaScript UTF-16 code units. Frontend conversion is explicit. Multi-page claims carry multiple references; no span crosses a page.
- Canonical page text preserves the revision's chosen logical reading order. The original PDF is unchanged. Normalized search text may unify Persian/Arabic yeh/kaf, whitespace, and digit variants; maintain a per-range map back to canonical offsets. Diacritic/half-space normalization cannot discard provenance. Quotes and highlights use canonical text, not search-normalized offsets.
- Boxes use normalized `[x0,y0,x1,y1]` within the displayed crop box with top-left origin and recorded page rotation. Store the transform from native PDF points or OCR raster pixels. A span may map to multiple boxes/lines. Recompute screen rectangles under zoom/rotation; do not treat pixels from one zoom as stable coordinates.
- Native extraction may have poor logical order, missing spaces, or absent reliable boxes. Assign quality flags and support page-level navigation without fabricated highlights. If text order is unreliable, exclude that page from AI until remediated.
- OCR renders the original page at recorded resolution/rotation, produces word/line text and confidence plus boxes, and maps those boxes through the raster-to-page transform. Mixed pages require region classification and deduplication; do not concatenate native text and OCR into duplicate evidence. Preserve provenance (`native`, `ocr`, `mixed`) per span/region and evaluate confidence, not just character count.

**Example source (illustrative, not an actual extracted fixture):**

```json
{
  "source_id": "src_example_01",
  "document_id": "<64-character-sha256>",
  "extraction_revision_id": "rev_example_01",
  "pdf_page_index": 2,
  "printed_page_label": "۱",
  "span_start": 0,
  "span_end": 12,
  "boxes": [[0.10, 0.12, 0.82, 0.17]],
  "provenance": "native"
}
```

For `pdf_page_index = 2`, the UI shows «صفحهٔ PDF: ۳» and «شمارهٔ چاپی: ۱». A citation is resolved through an authorized API, not an arbitrary path or HTML embedded by a model.

## Core entities and relationships

All owner-scoped records carry or inherit an enforced owner key; database joins must verify that relationship, including background jobs.

| Entity | Important fields and relationships |
| --- | --- |
| User | Opaque ID, identity-provider subject (later), preferences; owns books and usage budgets |
| Book | Owner, opaque book ID, document hash, private object key, safe user title, file size, page count, reading readiness, deletion state |
| ExtractionRevision / Page | Book → revisions → pages; versions, index, label, canonical/search text, normalization map, boxes, provenance, quality, per-stage readiness |
| Passage / Source | Revision/page, canonical spans, region boxes, quality; immutable source IDs; passages are retrieval units, not authorization units |
| ReadingState / ConfirmationEvent | User/book → one active state (`V`, `K`, `F`, `boundary_revision`, optimistic state version); explicit confirmation/correction audit events without raw story content |
| Conversation / Turn | Owner/book, request, answer, source IDs, evidence envelope, active boundary revision at creation, validation/provenance; history is eligibility-filtered on every use |
| StoryFact / CharacterFact | Owner/book/revision, introduced name/fact/relationship, source references, required knowledge envelope, uncertainty; immutable progressive facts rather than overwritten global biographies |
| Scene | Revision, bounded source interval(s), spoiler-safe context/label, selector version; no unbounded future scene title |
| Asset | Scene/book/owner, image or audio, generated/selected/prerecorded origin, provider/model or catalog license, source envelope, private object key, status, duration/expiry |
| Job / Attempt | Owner/book, operation, idempotency key, state, lease, retry count, input versions, cancellation, redacted error; attempts link to usage |
| Usage / BudgetReservation | Owner/job/attempt/provider, units, tokens/pages/seconds/images, price-version and currency, estimated/reserved/actual charge, reconciliation state |

Deletion marks a book inaccessible immediately, cancels jobs, and asynchronously purges original/extracted/derived objects and history; the worker rechecks deletion before publishing. Retain only minimal non-content billing records where needed. Backup expiry is a disclosed unresolved production decision, proposed at 30 days; do not promise instantaneous removal from backups.

## Progress and knowledge schema

The future richer `V` can add `viewport_anchor` to the current `{pdf_page_index, zoom_or_fit}`. `K` and `F` use `{pdf_page_index, offset}`. Phase 1 persists them at the start without mutation. Phase 2 introduces explicit confirmation/correction controls before any companion: whole-page confirmation of page `i` uses `(i+1,0)`, and `(page_count,0)` denotes document end. Partial-page offsets require a verified immutable extraction revision; never infer confirmation from screen position.

`K` authorizes `[start,K)`. `F` is the maximum explicit historical confirmation and may exceed corrected `K`. `boundary_revision` increments for every `K` change; `state_version` protects concurrent writes. Re-extraction preserves whole-page sentinels, but partial-page boundaries require a verified mapping or reset to the previous safe page start with user notice. Historic source references keep their old revision.

Confirmation can only extend or preserve `K`; an earlier confirmation does not rewind it. Lowering requires the distinct correction operation. A full reset explicitly resets both `K` and `F`; ordinary correction preserves historical `F`.

API/worker obtain an authorized context through one shared policy module. They do not accept a client-supplied boundary as authority. `V` can propose a scene location but never grants access. See the [policy](spoiler-policy.md) for retrieval clipping, prompt/data isolation, and revalidation on completion.

## Draft HTTP contracts

All routes below are **draft, unimplemented**, under `/api/v1`. JSON uses machine numbers/IDs; the interface localizes them. Session cookies are HttpOnly/Secure in hosting, with CSRF protection for mutations and explicit allowed origins. The API derives the owner from the session, never a submitted owner ID. Local development identity is allowed only on loopback with an explicit dev mode; hosted startup must reject it.

| Method / path | Input | Success / important conditions |
| --- | --- | --- |
| `POST /books` | Multipart PDF, optional neutral user title, `Idempotency-Key` | `202 {book_id, job_id, reading_status:"validating"}` after stored upload; limits may yield `413`, invalid format `415/422`. No AI-ready claim. |
| `GET /books` | Cursor, bounded page size | `200` owned records and readiness, no future derived names/previews |
| `GET /books/{id}` | Session | `200` metadata, page count, extraction status, active revision; inaccessible records return `404` |
| `GET /books/{id}/file` | Optional HTTP byte range | Authorized `200/206` PDF bytes; supports PDF renderer range access. Object keys not disclosed. |
| `DELETE /books/{id}` | State/version confirmation | `202 {deletion_job_id}`; immediately deny further access |
| `GET /books/{id}/reading-state` | Session | `200 {V,K,F,boundary_revision,state_version}` |
| `PATCH /books/{id}/reading-state/view` | `V`, `expected_state_version` | `200` saved state; **cannot** write `K/F`; `409` stale version |
| `POST /books/{id}/reading-state/confirm` | End position, explicit `confirm_contiguous_prefix:true`, `expected_state_version` | `200` atomic `K`, max historical `F`, new revisions; `422` invalid end position |
| `POST /books/{id}/reading-state/correct` | Earlier boundary, `expected_state_version` | `200` lower `K`, unchanged `F`, new revision, invalidation; `409` concurrent state change |
| `POST /books/{id}/process` | Stages (`extract`, `ocr`, `index`), idempotency key | `202 {job_id}`; authenticated owner, quota and existing stage checks |
| `GET /jobs/{id}` | Session | `200 {state,stage,completed_units,total_units?,retry_after?,error_code?,result_id?}`; no raw provider prompt/error |
| `POST /jobs/{id}/cancel` | Idempotency key | `202` cancellation requested, or current terminal state; no guarantee of provider refund |
| `GET /books/{id}/sources/{source_id}` | Optional expected extraction revision | `200` eligible clipped quote, page label/index, boxes; `409` changed revision, `404` ineligible/missing source |
| `POST /books/{id}/companion/requests` | Persian question, optional eligible conversation ID, mode `brief/expand`, idempotency key | `202 {request_id,job_id,boundary_revision}`; `409` insufficient extraction, `429` quota/concurrency limit |
| `GET /books/{id}/companion/requests/{request_id}` | Session | `200` status or validated answer `{text,sources,provenance}`; obsolete-boundary result withheld with generic `409` |
| `GET /books/{id}/characters` | Session | `200` only eligible progressive facts/relationships and sources; same read-time boundary enforcement |
| `POST /books/{id}/illustrations` | Eligible scene ID, idempotency key, expected boundary revision | `202 {job_id}` after explicit request and quota reservation; disabled capability `409` |
| `PUT /books/{id}/media-preferences` | Independent `illustrations_enabled`, `audio_enabled`, volume | `200` saved preferences; disabling cancels relevant pending work and blocks delivery |
| `POST /books/{id}/audio/selection` | Eligible scene ID, expected boundary revision | `200` selected catalog reference, license and provenance; never labeled generated |
| `POST /books/{id}/audio/generations` | Eligible scene ID, idempotency key | Later Phase 6b only: `202 {job_id}`; dedicated music provider and budget must be enabled |
| `GET /books/{id}/assets/{asset_id}` | Session | `200` authorized asset metadata/content handle; rechecks knowledge/preference/owner; no public permanent URLs |
| `GET /usage` | Session, bounded date range | `200` consumed/reserved/estimated usage, without keys or raw content |

Common draft errors: `{error:{code,message_key,params,retryable,request_id}}`, with stable keys localized by the interface; `401` expired/missing session, `404` missing or unowned resource, `409` revision/state/capability conflict, `422` invalid input, `429` rate/budget limit, `503` provider unavailable. No error reveals whether another owner has the same document. A request accepted with `202` is not a successful AI answer. Cached GET results still pass authorization; private data is never CDN-public.

## Processing and jobs

Proposed job state machine:

```text
queued → running → succeeded
                 → retry_wait → queued
                 → failed
queued / retry_wait → cancelled
running → cancel_requested → cancelled
                            → failed (if cancellation cannot be completed cleanly)
```

Attempts record timestamps, leases, timeouts, reason codes, and provider request IDs (redacted). A crashed worker's expired lease allows recovery; cancellation/deletion/boundary checks run before any new attempt and before publishing. Durable at-least-once execution requires idempotent stages and transactional output publication, not an assumption of exactly-once calls. If a provider completes after cancellation, quarantine/discard the result and reconcile usage; never mark it visible success.

- Stage pipeline: validate → inspect pages → native extraction → classify low-quality/image regions → Persian OCR where required → merge/deduplicate → quality gate → normalize/map → page-local indexing. Publish per-page stage status and immutable successful revisions. A bad page does not erase healthy page evidence, but missing pages are never bridged with invented narrative context.
- Proposed OCR candidate: Tesseract Persian `fas`, with `fas+eng` evaluated for mixed Latin material. The [Tesseract language data documentation](https://tesseract-ocr.github.io/tessdoc/Data-Files-in-different-versions.html) lists Persian support; this is availability evidence, not proof of quality for novels. Evaluate fast/best data, rendering resolution, skew, columns, and Persian shaping before selecting a default. Managed OCR remains an adapter alternative only after cost/privacy review.
- Extraction/OCR parse untrusted files under bounded CPU, RAM, wall time, page count, raster dimensions and temporary disk usage; reject embedded active content/external resource fetching. Keep parser/OCR dependencies patched. Password-protected/damaged PDFs receive a clear unsupported/recovery state rather than unsafe automatic repair.
- Proposed retries: up to three total attempts with jittered waits around 2 s and 10 s for transient network/429/5xx errors, honoring longer provider retry hints within a job deadline. Do not retry validation/authorization/quality failure automatically. Stage-specific OCR and generation deadlines will be set from Phase 2/3/5/6 measurements.
- External call ambiguity: before resubmission, consult provider status/idempotency support. If outcome is unknown and the provider cannot deduplicate, mark `failed` with `outcome_unknown`, keep its budget reservation pending reconciliation, and require an explicit retry. Do not blindly create duplicate billed generations.
- Workers prioritize reading inspection and text work above media. Proposed concurrency: one OCR job globally at first, one language job per owner, one media job per owner; configurable after measurements. Queue wait is visible and included in end-to-end latency.

## Retrieval, memory, and media authorization

Enforce ownership, current extraction revision, and `[start,K)` **before** ranking or constructing prompts. Use allowed page text sliced at the boundary, then create/score passages. An intersecting passage is clipped before ranking, not merely filtered after generation. Start with normalized lexical matching over eligible material; do not index whole-book summaries or feed full-chunk future embeddings to a partial-boundary search. Future semantic retrieval must embed independently eligible units or recompute clipped boundary units and prove isolation.

Each answer/fact/scene/asset stores a source envelope and the boundary revision at creation. A mere low page anchor does not make an artifact safe: all its inputs, captions, model prompts, history and facts must have been eligible. Reuse requires compatible policy/model/prompt/extraction versions and an eligible full evidence envelope. Lowering `K` starts a fresh eligible conversation context; do not reuse an old conversation summary that contains later information.

Companion output is structured Persian text plus source IDs from an allowlist; validate citation existence, spans, entitlement, and support. Unsupported or unverifiable claims are rejected/abstained rather than invented. A verifier is defense in depth, not proof against pretrained-model spoilers. No web retrieval or tool execution from book text. Treat PDF content, metadata, filenames, user questions, and prior model text as untrusted input. Never ask a model to infer the true ending from its memory.

Scene selection is bounded by both `V` and `K`; see the exact cutoff rule in the [policy](spoiler-policy.md). An image prompt and its alt text use only grounded current scene attributes. Audio descriptions/tags use no future plot or character arc. Licensed tracks may be selected by mood, but are never described as generated. Client scene tokens and server authorization prevent an older completed asset from replacing a newly selected scene.

## Caching, quotas, and cost

- Cache key includes owner ID, book/document, extraction revision, exact boundary (plus creation boundary revision), eligible scene/evidence fingerprint, provider/model/prompt/policy versions, and media settings. No cross-owner cache. A cache hit still requires current boundary authorization; lowering `K` invalidates ineligible records and local views immediately. Initial implementation conservatively rejects all responses from a different boundary revision.
- Budget reservation happens transactionally before enqueueing paid work. Proposed default ceiling USD 2 equivalent per owner/day is pending approval, not enabled. Separate caps cover images/day, generated-audio duration/day, token limits, upload pages, and concurrent jobs. Rate limits apply to free/cached requests too. Input/output ceilings prevent a request from exceeding its reservation.
- Record estimated, reserved, and actual units/cost by attempt, provider/model, price-table version, currency, and cache status. Unknown prices remain marked unknown; reconcile provider charges and retries, never silently count them as free. Cancelled or failed calls can still cost money. A hard ceiling requires a conservative upper-bound reservation; if the provider cannot bound usage, keep that paid operation disabled under a hard-budget mode.
- Generated media is reused only for an identical authorized scene/context/version; navigation never triggers repeated paid work. No speculative next-chapter generation. Proposed initial question cap 1,000 characters, brief answer cap approximately 300 output tokens with a separate bounded expansion; validate Persian word count and utility empirically.

## Isolation, storage, and secrets

Apply owner authorization to PDFs, progress, sources, jobs, usage, conversation turns, character facts, caches and asset delivery, not only to library lists. Add cross-owner negative tests in Phase 2. Use non-guessable IDs plus authorization; opaque IDs alone are insufficient. Validate all source/scene IDs against their book and revision. Provider calls are server-side; web configuration never contains API keys.

Use private encrypted-at-rest hosted storage and TLS. Original filenames remain private metadata; internal keys are opaque and carry no plot terms. Do not send original filenames, title/author metadata, printed future chapter headings, or global descriptions to generation unless demonstrably needed and safe. Prefer serving sensitive generated assets through authenticated endpoints with private/no-store caching; short-lived object handles, if later introduced, cannot replace boundary checks. No global service-worker cache for private AI outputs.

Minimize telemetry to request/job IDs, timestamps, sizes, latency, usage, and error categories. Do not log full books, user questions, generated content, provider keys, signed URLs, or embeddings. Let owners delete books/data; make retention and provider data handling visible before remote processing is enabled. Provider privacy/storage terms and permitted processing regions remain unresolved deployment prerequisites.

## Local development and eventual deployment

Phase 1 needs only a local frontend and an original/authorized PDF fixture; it does not install a database for the first rendering task. Phase 2 introduces local PostgreSQL, private filesystem storage, API and worker processes with explicit loopback development identity and no live provider dependency. Provider doubles are test-only and visibly synthetic in reports. Production credentials and paid adapters remain off by default until separately configured/authorized.

Eventual deployment proposes static frontend hosting plus one API service and one worker from the same backend image, managed PostgreSQL, private object storage, TLS, a real identity provider, schema migrations, secret injection, backups and bounded monitoring. Avoid orchestration clusters/microservices unless evidence warrants them. Region/provider access, pricing, storage policy and identity are decisions before hosted release, not established facts.

Phase 7 verifies migrations, backup restore, deletion/retention, authorization, load/failure behavior, accessibility and rollback. Basic protections belong in each introducing phase. Local frontend commands already exist in [README](../README.md); infrastructure and deployment remain outside Phase 1 authorization. Per the current user instruction, use no Computer Use; report browser behavior that has not been exercised as **NOT TESTED**.
