# Technical architecture

Status: **Phase 2 local text extraction and source mapping implemented, 2026-12-01**. React/TypeScript, Vite, PDF.js and IndexedDB are the complete current stack. No backend, provider, embeddings, remote storage, OCR or complex job system is introduced. All supported PDFs are confirmed to contain accessible text. The former OCR plan and Phase 2A/2B split are superseded.

[Product](product.md) owns scope, [design](design.md) owns the experience, [spoiler policy](spoiler-policy.md) owns future knowledge authorization, and [roadmap](roadmap.md) owns phase sequencing. Phase 3 is upcoming and has not started.

## Implemented components

| Component | Responsibility |
| --- | --- |
| `App.tsx` | Local library, import/remove, preferences, stable SHA-256 document identity and saved viewing position |
| `Reader.tsx` / `pdf.ts` | Original PDF rendering, page controls, zoom/fit, worker setup, resource cleanup and PDF errors |
| `extraction.ts` | Pure page ordering, raw-item preservation, paragraph-like blocks, normalization and source-offset mapping |
| `useExtraction.ts` | One-page incremental extraction, current-page priority, cancellation, retry/resume and progress |
| `BookTextPanel.tsx` | Collapsible bilingual current-page text inspection and source-page navigation |
| `storage.ts` | IndexedDB migration, atomic page publication, reuse/regeneration and deletion guards |
| `i18n.ts` / CSS | Centralized Persian/English copy, RTL/LTR shell and restrained literary styling |
| `scripts/check-extraction.mjs` | Focused CLI check using the existing original Persian PDF and the actual mapping module |

There are no additional runtime dependencies. Vite's existing transpiler is reused by the CLI check without a second type check. The original-page renderer is unchanged; interface language/fonts never translate or restyle the PDF. The PDF.js worker, CMaps, standard fonts and WASM are local build assets; license notices remain included.

The [PDF.js API reference](https://mozilla.github.io/pdf.js/api/draft/api.js.html) is the primary library reference. The implementation uses page text content, item transforms and optional document page labels. That API does not establish correct reading order for every Persian PDF.

## Local data flow

1. Import validates a PDF and hashes its exact bytes. Metadata and the original blob are stored atomically, with a unique book `instanceId`. Existing duplicate PDFs retain their saved position.
2. Opening a book loads the same PDF.js document used for reading. Extraction starts after a short initial yield, even when the text panel is collapsed. No PDF or text is uploaded.
3. A loop processes one page at a time, preferring the currently viewed unfinished page. PDF.js parses/extracts in its worker; ordering/normalization happens per page on the main thread, with a timer yield between pages. This avoids one whole-book synchronous operation but is not a measured responsiveness guarantee for unusually dense pages.
4. Each completed page and its manifest progress commit in one IndexedDB transaction. Reading does not wait for extraction. Failed pages are recorded without fabricated text and other pages continue; explicit retry attempts unfinished pages without duplicating completed rows.
5. Closing/switching the reader aborts the loop. Committed pages remain; reopening resumes incomplete work. Completed compatible generations are reused. A reload/crash may leave a processing status, which also resumes on reopen.
6. Regenerate creates a fresh generation and deletes prior extraction pages. A changed extraction/schema/PDF.js version also creates a fresh generation. This expires old source IDs explicitly; future derived content must be invalidated rather than silently reusing offsets.

There is no persistent background process when the book/app is closed, no queue service, and no guarantee that a browser will continue work in a suspended tab. Closing the app requires reopening it from the local server; app assets are not service-worker cached.

## IndexedDB schema and migration

Database `ai-book` advances from version 1 to **2**. Existing stores are retained, not recreated:

| Store | Key / purpose |
| --- | --- |
| `books` | SHA-256 `id`; filename, title, page count, size, dates, `instanceId`, `reading.V/K/F` |
| `pdfs` | Document ID; original PDF Blob |
| `preferences` | Named preference such as interface language |
| `extractions` | `documentId`; current extraction manifest |
| `extractedPages` | Composite `[documentId, generationId, pdfPageIndex]`; index on document ID for deletion |

Migration adds `instanceId` only to legacy book records that lack it and creates the two extraction stores/index. It preserves PDF bytes, metadata, language, viewing position and `K/F`. Migration and browser-storage behavior are **NOT TESTED** in a real browser.

A manifest contains document ID, book-instance ID, generation UUID, extraction version, schema version, PDF.js version, page count, completed/failed page indexes, status and timestamp. Its statuses are `processing`, `paused`, `complete`, `failed`; these are local progress markers, not durable server jobs. Page `put` plus set-based completed indexes make repeat publication idempotent.

Every page/status write checks BOTH the current book instance and manifest generation within the same read/write transaction. Removal atomically deletes the book, PDF, manifest and all page rows. A stale session cannot write after deletion; reimporting identical bytes gets a new book instance, so an old run cannot attach itself to the replacement. A competing regeneration similarly invalidates older writes. This is implemented protection, not a browser race-test result. Cross-tab progress notifications are not implemented.

A denied/full/blocked store produces localized errors and retry. Completed pages remain saved; extraction writes never update `V/K/F`. No binary PDF data uses localStorage. Browser quota eviction/site-data clearing can remove both books and extracted text; retain original PDFs.

## Document, generation and page identity

- `documentId` is the existing SHA-256 of exact original bytes. It is not a public authorization token. New bytes are a different book identity.
- `instanceId` separates successive imports of those same bytes after deletion.
- `extractionVersion` is currently `taleaura-text-1`; `schemaVersion` is 1 for extraction records (distinct from IndexedDB version 2). `pdfjsVersion` records the pinned engine. Bump algorithm/schema versions when ordering, normalization or serialization changes incompatibly.
- `generationId` is a UUID representing one extraction revision. Stable item/block IDs include document, version, generation, physical page index and an ordinal. Reopen/retry reuse them; regeneration deliberately changes them.
- `pdfPageIndex` is zero-based and authoritative for order/navigation. PDF.js page calls use index + 1. `printedPageLabel` is an optional exact string from the PDF page-label catalog, not inferred from page text or used for ordering. A number drawn on a page may exist even when the catalog provides no label.
- Each page has explicit previous/next physical page indexes in the same document/generation. Blocks never span pages. No semantic paragraph-continuation claim or cross-page text concatenation is made.

The Phase 0 names `document_id`, `extraction_revision_id`, and `pdf_page_index` correspond to current local `documentId`, `generationId` plus version fields, and `pdfPageIndex`. The current camelCase contract is authoritative for Phase 2; no HTTP schema is implemented.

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

For future filtering, `K` must use raw-page code-point positions in a known extraction generation. Clip raw evidence before retrieval; use explicit maps when relating normalized matches to raw spans. Regeneration must expire/remap partial boundaries and derived citations before any AI use. Whole-document extraction and manual text inspection do not authorize a model to use future content.

## Verification and limits

`npm run check:extraction` passes on the supplied original six-page Persian text PDF: **6 pages, 16 blocks, 45 mapped text items**. It checks known Persian words on the expected pages, identity/labels/neighbor indexes, original-item preservation, deterministic block IDs, raw-item spans/coordinates and length-changing normalization (including an astral character, ligature, ZWNJ, punctuation and paragraphs). It uses the actual pure extraction module, not a second implementation, and logs counts rather than book contents.

`npm run build` passes with type checking. Browser rendering/interactions, storage upgrade/persistence/deletion races, cross-tab notifications and responsiveness remain **NOT TESTED**. No browser automation is used. The fixture is focused evidence, not a broad extraction-quality benchmark or PDF accessibility certification.

## Future service architecture, not Phase 2 implementation

Retain a modular solo-developer direction if a server becomes necessary: React/TypeScript frontend, one FastAPI application, PostgreSQL, private object/file storage, a shared-codebase worker only for work that actually needs durability, and provider adapters. No microservices, vector database or extra queue are prerequisites. Choosing/configuring these services belongs to later authorized work; the local extractor needs none of them.

Potential future entities include authenticated owner, hosted book, immutable extraction revision, source passage, confirmation event, conversation turn, progressive character fact, scene, asset and usage/budget reservation. Owner checks must cover every file/source/job/history/cache/asset operation, not only library lists. Keep keys server-side, use private storage and TLS, minimize logs, and decide deletion/backup/provider retention before remote processing. The proposed 30-day backup expiry remains unresolved, not a local-storage promise.

Draft later API families could cover book upload/list/file/delete, reading-state view/confirm/correct, source resolution, companion requests, progressive characters, media preferences/assets and usage. They are not current endpoints. Confirm/correct must be separate from view saves; source access must enforce owner, extraction revision and `K`. Provider errors should use stable localization keys, not raw prompts or secret-bearing errors.

Phase 3 must first design explicit knowledge confirmation, `K` filtering before retrieval, evidence-grounded Persian responses and source allowlists, plus safe server-side provider configuration. Prioritize a minimal required server boundary rather than importing the entire former backend plan. No provider has been selected or invoked.

Later billed work needs transactional budget reservations, idempotency, bounded retries/cancellation, reconciliation of ambiguous provider outcomes and private caches keyed by owner/document/revision/boundary/model/prompt/policy. Cancelled calls can still cost money. Audio selection and actual generation must retain distinct provenance. None of that changes Phase 2's zero-provider local extraction.

Eventual deployment may use static frontend hosting, one API, one worker if needed, managed PostgreSQL/private object storage, authenticated sessions, migrations, backups and rollback. Region/access/pricing/retention remain unresolved. Source push is not deployment. The user prohibits Computer Use; use CLI evidence and report untested browser behavior honestly.
