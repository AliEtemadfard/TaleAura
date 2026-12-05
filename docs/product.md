# Product definition

Status: **Phase 3 grounded companion implemented, 2026-12-02**. **Confirmed:** accessible-text PDFs, bilingual interface, explicit K confirmation/correction, bounded lexical retrieval, grounded chat and per-book history. **Proposed implementation choice, now implemented:** a loopback relay supporting the explicitly selected NVIDIA Nemotron model, optional free-only OpenRouter and optional Ollama, disabled until provider settings are present. One authorized synthetic NVIDIA live smoke returned HTTP 200 and a valid citation; broad live-model quality remains NOT TESTED. Browser acceptance and live-model quality remain **NOT TESTED**. See [README](../README.md) for commands.

**Verified access diagnostic, 2026-12-03:** direct Node/relay requests reproduced HTML HTTP 403, while Windows HTTP through its configured system proxy returned HTTP 200 for public metadata. Explicit server-only proxy support now lets the relay use that existing trusted network path. One synthetic Persian relay request then returned HTTP 200 with a schema-valid clarification; this is connectivity evidence, not cited-answer quality. The UI still distinguishes gateway/network denial from API permission denial. Long-term provider access remains **Unresolved**; PDF reading stays independent. See [current diagnostic](../README.md#configure-the-companion-nvidia-hosted-api).

**Confirmed local-debug amendment, 2026-12-03:** the user explicitly requested a private log of model inputs, returned/rejected outputs and user-facing results. The implemented opt-in journal is `.local/companion-debug.jsonl`, enabled via server-only `TALEAURA_DEBUG_LOG=1`. It includes source excerpts and chat only in this ignored file; credentials/reasoning fields remain redacted. The UI discloses the diagnostic mode. The journal is separate from book memory, retained until manually removed, and never used as grounded context or remotely published. See [debug logging](../README.md#private-companion-debug-log).

**Confirmed revised policy, implemented 2026-12-05:** replace strict shared-quotation validation with permissive whole-answer text overlap. The question, explicit allowed page ceiling and bounded relevant sources are sent to the model. The context ceiling is the earlier of K and the viewed-page end; navigation writes no knowledge confirmations. Related paraphrases and translated answers can pass with eligible evidence, without the same quote in every source. Absent quotation text is omitted, misplaced source attachments are corrected, and wholly unrelated responses can receive two relevance repairs before an error. This heuristic does not prove semantic truth or guaranteed spoiler prevention. Local token/cost recording remains unchanged. See [current policy](../README.md#response-overlap-and-page-ceiling) and [usage/cost](../README.md#local-llm-usage-and-cost).

**Confirmed UI redesign, implemented 2026-12-05:** the library now offers neutral typographic covers, a continuation card, search and sorting. The original PDF occupies a quiet reader with compact edge controls; an on-demand companion opens from its launcher. Range, memory and privacy details are contextual disclosures rather than permanent explanatory paragraphs. Explicit K confirmation/correction, view-ceiling gating, source references and remote-sharing disclosure remain. The visual design is an implementation choice; browser appearance, focus and responsive behavior remain **NOT TESTED**. See [design](design.md#reader-first-redesign-implemented-2026-12-05).

## Audience and value

**Proposed primary audience:** Persian-speaking adults reading novels they already possess as PDFs, on phones and laptops, who want a little help remembering people and events without breaking concentration. A secondary audience is readers returning after a gap. The portfolio audience should be able to inspect engineering decisions, source evidence, evaluation results, and honest limitations.

The value proposition is a quiet reading space with a companion anchored to the reader's confirmed progress. It preserves the authored PDF and offers optional mood and imagery without turning reading into a chat session. The Living Library is a creative direction, not a final name or trademark decision.

## Confirmed requirements and proposed acceptance criteria

| ID | Confirmed requirement | Proposed observable acceptance criterion |
| --- | --- | --- |
| R01 | Persian PDFs only | Import accepts valid PDFs and rejects other formats with guidance in the selected interface language. A PDF signature/parser check complements extension/MIME checks. Non-Persian content is outside supported quality guarantees. |
| R02 | Bilingual Persian/English interface; Persian-default companion, English on explicit request | Persian is the default with RTL; English uses LTR. Persist language and preserve the open book/page during switching. Centralized stable translation keys cover controls, errors, settings and accessible labels. Never translate or restyle PDF content. |
| R03 | Original PDF pages; extracted text connected to them | Reading retains the original PDF. Text-block source buttons navigate/focus its physical page; raw items/spans/coordinates remain traceable. Precise visual highlighting is not implemented. |
| R04 | All supported PDFs already contain accessible text | Extract with PDF.js only; no OCR or scanned-document processing. A page without accessible text gets an honest empty state; missing content is never invented. |
| R05 | Mobile and desktop | Core journeys pass at 360 px and 1440 px viewport widths, plus keyboard and phone zoom checks; PDF pan/zoom never creates horizontal scrolling in the surrounding interface. |
| R06 | Progress between sessions | Retain PDF bytes, view/zoom, language and separate `K/F` locally. Reuse saved extraction pages and resume unfinished ones on reopening. Browser restart/storage behavior remains NOT TESTED. Server persistence and synchronization are future decisions. |
| R07 | Illustrations and audio independently optional | Four combinations (both off, either on, both on) work. Both default off; disabling one stops its work/playback without changing the other. |
| R08 | AI must not block reading | A timeout, disconnected worker, failed extraction, or exhausted AI budget leaves PDF navigation usable. Pending AI never overlays or locks the book. |
| R09 | Brief, friendly grounded companion | Default response is 1–3 short Persian sentences, usually at most 80 Persian words, with related original-source references and a permissive overall overlap check; expansion is explicit. No-overlap responses are withheld, without a claim-level truth guarantee. |
| R10 | Navigable source references | Each citation resolves within the same document/extraction revision; PDF index and printed label are visibly distinguished. Citation navigation changes `V`, never `K`. |
| R11 | Truthful AI/media provenance | Live outputs identify generated versus selected/prerecorded origins; test doubles never appear as live production responses. Unavailable capability has an honest empty state. |

## Shared progress language

The [spoiler policy](spoiler-policy.md) is authoritative. `V` is the currently viewed position; `K` is the active, reader-confirmed knowledge boundary; `F` is the furthest previously confirmed position. New books start with no confirmed story text (`K = start`, `F = start`). Merely opening, scrolling, dwelling, or restoring a page never advances `K`.

**Proposed default:** the reader explicitly confirms the end of a page with «تا پایان این صفحه خوانده‌ام». A jump ahead offers «خواندن همهٔ صفحه‌های قبل را تأیید می‌کنید؟» before extending the contiguous prefix. The reader can lower `K` with «محدودهٔ دانسته‌ها را اصلاح کن». `F` is history, never permission to reveal later information. All optional features inherit the same boundary. This reduces risk; pretrained models can still know famous novels, so absolute spoiler prevention is not promised.

**Phase 3 implementation:** explicit confirmation sets K to the current page end only after confirming the contiguous prefix. Correction can lower K (including to zero); F remains the maximum and boundary_revision increments. Phases 1–2 persisted compatible `K/F` fields independently. Extraction completion, source jumps and opening the text panel never confirm reading. Whole-document extraction is internal preparation; the text-inspection panel is explicit access to the user's own PDF content, not an AI answer.

## Journeys

1. **Import and begin:** choose «افزودن PDF» / “Add PDF”, validate/import locally, then open from the library. Reading stays independent from text processing. Supported files contain text; an empty extraction page is identified without proposing OCR. There are no PDF uploads or AI placeholders. Sending a question shares only bounded confirmed excerpts and eligible recent conversation with the configured provider (selected NVIDIA, optional OpenRouter or local Ollama).
2. **Read and return (Phase 1):** navigate pages, enter a physical PDF page number, zoom or fit to width, leave, and reopen at saved `V`. Reload returns to the library. Both languages preserve the open book/page when switched. Persistence errors offer save retry. Viewing a later page keeps `K/F` unchanged; confirmation is a separate Phase 3 action.
3. **Inspect text (Phase 2):** open «متن کتاب» / “Book text” below the PDF; inspect current-page raw or normalized blocks, saved-page progress and optional printed PDF label. «نمایش صفحهٔ اصلی» / “Show original page” focuses the original page. Retry failed pages or regenerate a new extraction generation. Closing the reader pauses work; reopening resumes it. Extraction starts when a book is opened, even if the secondary panel remains collapsed.
4. **Ask briefly (Phase 3 plus confirmed local memory):** confirm the pages read, then ask a question or use summary, selected-passage explanation, character or relationship shortcuts. Answers default to Persian, support an explicit English request and link related original PDF passages. The viewed-page end additionally caps K-authorized context, including history/memory and delivery. A short exact excerpt is optional; the same quotation need not appear in all sources. Overall quote/word/name overlap can accept a related answer, while missing quotations are omitted and no-overlap output gets at most two relevance repairs. This is a loose relevance heuristic, not semantic entailment. Save only eligible non-interpretive independently supported sentences in memory, excluding name-only/shared-overlap hints. Clear chat/memory together; correction/regeneration/deletion still invalidate pending work. See the [current policy](../README.md#response-overlap-and-page-ceiling).

## Scope and sequence

The [roadmap](roadmap.md) defines phases 0–7. Phase 1 provides the original-page bilingual local reader. Phase 2 adds incremental local native-text extraction, normalization/source mapping and a compact text panel. Phase 3 adds the grounded companion, explicit boundaries, lexical retrieval and a minimal Node loopback relay using the existing tooling. It adds no account or remote book storage; Undici 6 supplies the server-only proxy transport. Phases 4–7 retain progressive memory, illustrations, adaptive audio/dedicated music, and release reliability. No backend or knowledge controls are introduced in Phase 2.

**Excluded from this plan:** EPUB/Word input, an ebook store, public/shared book libraries, social chat, a full-screen chatbot home, arbitrary web knowledge about novels, translation of book text, narration/TTS, autonomous long-form book generation, reconstructed/reflowed PDFs, and seamless multi-device offline sync. Interface localization is included. A public release, content licensing commitments, and production spending require explicit later authorization.

## Proposed product defaults

| Decision | Proposed default and reason | Revisit by |
| --- | --- | --- |
| Library ownership | Local browser-profile library with no shared cache or uploaded text. Owner-isolated hosted books remain a future proposal. | Before any hosted storage |
| Accounts | No identity or authentication layer in Phase 2. Require authenticated isolation if remote private storage is introduced. | Future hosted-service design |
| Offline | Phase 1 keeps PDF bytes in IndexedDB. Already loaded app code can read stored PDFs without remote book fetching, but reopening/reloading requires the local app server. No service worker/offline-installation promise. | Revisit after actual device/storage checks |
| Media | Both off initially; one explicit illustration request per eligible scene; quiet licensed audio selection first. No automatic paid generation. | Phases 5–6 |
| Costs | Proposed per-owner daily ceiling USD 2 equivalent; image/music each need separate tighter quotas. All paid calls disabled until provider and budget are explicitly enabled later. | Before any future billed provider integration |
| Import limits | 50 MiB, 1,000 pages and one active picker import per app instance. One extraction page is processed at a time. | Future real-PDF evaluation/service design |
| Retention | Keep book/progress until owner deletion; failed staging uploads expire after 24 h; AI prompts not retained by app logs. Backup expiry proposed at 30 days. | Before hosted storage |

## Unresolved questions and assumptions

- **Assumption:** the user supplies books they may process; test material is original or authorized. Publisher/distribution rights for public samples are unresolved.
- **Unresolved:** final product name; target initial browsers/devices (proposed current Chromium desktop, Android Chrome, iOS Safari); representative Persian novels, unusual encodings, mixed-page samples, and screen-reader access expectations.
- **Unresolved:** hosting region, provider availability from the intended user location, privacy/retention terms, provider/model choices, and actual quality/cost. No price or availability is assumed current.
- **Unresolved:** account provider, recovery flow, production storage/backup policy, and whether cross-device progress is needed at initial hosted release.
- **Unresolved:** exact monthly/daily spend ceiling, licensed ambient catalog, audio rights, and acceptable generation delays. Proposed defaults are not spending authorization.

These decisions do not block local Phases 2–3. IndexedDB, accessible-text input, local storage and bilingual UI are established; explicit companion submission can send bounded excerpts to the configured remote API. Live account/region access remains NOT TESTED. Resolve identity/retention before any future hosted storage, provider terms/account access for the selected free API and budget authorization before any future paid calls, and media rights before Phases 5–6.

## Product quality and evidence

Phase 2 uses one focused CLI extraction check on the supplied original Persian PDF, plus the production build including type checking and documentation-link review. The CLI check verifies known text, all six physical pages, original-item spans/coordinates, deterministic IDs and length-changing normalization. Browser rendering/interaction, IndexedDB migration/persistence/deletion races and responsiveness remain **NOT TESTED**. No broad PDF-quality or accessibility guarantee is inferred from this fixture. Phase 3 adds focused synthetic tests for pre-ranking K clipping, history gating, citation/quote allowlists, stale delivery and the local HTTP relay. They use a test-only provider double; no claim-level live-model evaluation has run. The broader future release gates remain in the [evaluation plan](spoiler-policy.md).
