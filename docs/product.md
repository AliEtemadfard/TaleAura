# Product definition

Status: **Phase 1 implementation delivered; browser acceptance NOT TESTED, 2026-12-01**. Requirements marked Confirmed include the Phase 1 amendments: a bilingual interface and no knowledge-boundary controls in this phase. Local reader code exists and builds; later AI/backend requirements and numerical quality targets remain Proposed. See [README](../README.md) for executable commands and verification limits.

## Audience and value

**Proposed primary audience:** Persian-speaking adults reading novels they already possess as PDFs, on phones and laptops, who want a little help remembering people and events without breaking concentration. A secondary audience is readers returning after a gap. The portfolio audience should be able to inspect engineering decisions, source evidence, evaluation results, and honest limitations.

The value proposition is a quiet reading space with a companion anchored to the reader's confirmed progress. It preserves the authored PDF and offers optional mood and imagery without turning reading into a chat session. The Living Library is a creative direction, not a final name or trademark decision.

## Confirmed requirements and proposed acceptance criteria

| ID | Confirmed requirement | Proposed observable acceptance criterion |
| --- | --- | --- |
| R01 | Persian PDFs only | Import accepts valid PDFs and rejects other formats with guidance in the selected interface language. A PDF signature/parser check complements extension/MIME checks. Non-Persian content is outside supported quality guarantees. |
| R02 | Bilingual Persian/English interface; future companion conversations in Persian | Persian is the default with RTL; English uses LTR. Persist language and preserve the open book/page during switching. Centralized stable translation keys cover controls, errors, settings and accessible labels. Never translate or restyle PDF content. |
| R03 | Original PDF pages; extracted text connected to them | Reading uses the original PDF rendering; a source reference opens the correct PDF page and highlights its span where coordinates exist. Font settings affect interface text only. |
| R04 | Text PDFs first; plan scanned and mixed PDFs with Persian OCR | Extraction classifies each page; scanned pages remain readable immediately and show unavailable AI status until OCR passes quality checks in Phase 2. |
| R05 | Mobile and desktop | Core journeys pass at 360 px and 1440 px viewport widths, plus keyboard and phone zoom checks; PDF pan/zoom never creates horizontal scrolling in the surrounding interface. |
| R06 | Progress between sessions | Reopening a book restores `V`, zoom/fit preference, `K`, and `F` independently. Phase 1 persists on the same browser; server-backed persistence is introduced in Phase 2. Cross-device support needs separate conflict verification before it is claimed. |
| R07 | Illustrations and audio independently optional | Four combinations (both off, either on, both on) work. Both default off; disabling one stops its work/playback without changing the other. |
| R08 | AI must not block reading | A timeout, disconnected worker, failed extraction, or exhausted AI budget leaves PDF navigation usable. Pending AI never overlays or locks the book. |
| R09 | Brief, friendly grounded companion | Default response is 1–3 short Persian sentences, usually at most 80 Persian words, with at least one valid source per factual book claim; expansion is explicit. Unsupported claims receive an abstention. |
| R10 | Navigable source references | Each citation resolves within the same document/extraction revision; PDF index and printed label are visibly distinguished. Citation navigation changes `V`, never `K`. |
| R11 | Truthful AI/media provenance | Live outputs identify generated versus selected/prerecorded origins; test doubles never appear as live production responses. Unavailable capability has an honest empty state. |

## Shared progress language

The [spoiler policy](spoiler-policy.md) is authoritative. `V` is the currently viewed position; `K` is the active, reader-confirmed knowledge boundary; `F` is the furthest previously confirmed position. New books start with no confirmed story text (`K = start`, `F = start`). Merely opening, scrolling, dwelling, or restoring a page never advances `K`.

**Proposed default:** the reader explicitly confirms the end of a page with «تا پایان این صفحه خوانده‌ام». A jump ahead offers «خواندن همهٔ صفحه‌های قبل را تأیید می‌کنید؟» before extending the contiguous prefix. The reader can lower `K` with «محدودهٔ دانسته‌ها را اصلاح کن». `F` is history, never permission to reveal later information. All optional features inherit the same boundary. This reduces risk; pretrained models can still know famous novels, so absolute spoiler prevention is not promised.

**Phase 1 amendment:** the preceding confirmation/correction controls are future behavior, to be introduced in Phase 2 before the companion. Phase 1 persists compatible `K/F` fields at the start position and updates `V` only. It has no boundary chip, AI/media controls, retrieval or extracted text.

## Journeys

1. **Import and begin (Phase 1):** choose «افزودن PDF» / “Add PDF”, validate/import locally, then open from the library. Existing books remain available during an import or individual failure. Scanned pages render visually. Upload/extraction/OCR stages and their explanatory copy begin in Phase 2; no AI placeholder is displayed now.
2. **Read and return (Phase 1):** navigate pages, enter a physical PDF page number, zoom or fit to width, leave, and reopen at saved `V`. Reload returns to the library. Both languages preserve the open book/page when switched. Persistence errors offer save retry. Viewing a later page keeps `K/F` unchanged; no confirmation action exists yet.
3. **Ask briefly:** expand the marginal companion and ask «چرا لیلا به ایستگاه برگشت؟». Receive a short answer using only allowed sources; «بیشتر بگو» expands within the same boundary. «نمایش منبع» moves to evidence; «بازگشت به مطالعه» restores the previous viewing position without changing knowledge.
4. **Recall a character:** open «یادداشت شخصیت‌ها» for names already introduced before `K`; read a progressive note with dated source evidence, not a whole-book biography. An unintroduced name is neither suggested nor confirmed.
5. **See or hear a scene:** independently enable illustrations or audio. A scene must be grounded in confirmed text at/before the viewed position, never in the unread currently open page. If no eligible scene exists, remain empty/silent. Mobile artwork is collapsible. Audio requires an initial play gesture.
6. **Correct and recover:** lower `K`; clear visible later companion/history/media content immediately, cancel pending outputs, and reload eligible notes. A provider failure offers retry without losing the reading position. A replacement PDF is a new document and cannot silently inherit sources/progress.

## Scope and sequence

The [roadmap](roadmap.md) defines phases 0–7. Phase 1 delivers an original-page reader with local persistence and a bilingual interface. Phase 2 adds backend book storage, persistent records, extraction/mapping, evaluated Persian OCR and explicit boundary controls before AI use. Phase 3 adds grounded companion answers; Phase 4 progressive character/story memory; Phase 5 illustrations; Phase 6 adaptive audio followed by dedicated music generation; Phase 7 deployment hardening and portfolio evidence. Journeys 3–6 above describe later phases, not implemented Phase 1 features.

**Excluded from this plan:** EPUB/Word input, an ebook store, public/shared book libraries, social chat, a full-screen chatbot home, arbitrary web knowledge about novels, translation of book text, narration/TTS, autonomous long-form book generation, reconstructed/reflowed PDFs, and seamless multi-device offline sync. Interface localization is included. A public release, content licensing commitments, and production spending require explicit later authorization.

## Proposed product defaults

| Decision | Proposed default and reason | Revisit by |
| --- | --- | --- |
| Library ownership | Private per-user books; same-browser local reader first. Never a shared global cache of book content. | Phase 2 authentication design |
| Accounts | Loopback-only local development identity; authenticated owner sessions required before any hosted access. | Phase 2, before exposing storage |
| Offline | Phase 1 keeps PDF bytes in IndexedDB. Already loaded app code can read stored PDFs without remote book fetching, but reopening/reloading requires the local app server. No service worker/offline-installation promise. | Revisit after actual device/storage checks |
| Media | Both off initially; one explicit illustration request per eligible scene; quiet licensed audio selection first. No automatic paid generation. | Phases 5–6 |
| Costs | Proposed per-owner daily ceiling USD 2 equivalent; image/music each need separate tighter quotas. All paid calls disabled until provider and budget are explicitly enabled later. | Before Phase 3 live integration |
| Import limits | Phase 1 implements 50 MiB, 1,000 pages and one active picker import per app instance. No claim of exhaustive PDF compatibility. | Phase 2 server enforcement and authorized real-PDF evaluation |
| Retention | Keep book/progress until owner deletion; failed staging uploads expire after 24 h; AI prompts not retained by app logs. Backup expiry proposed at 30 days. | Before hosted storage |

## Unresolved questions and assumptions

- **Assumption:** the user supplies books they may process; test material is original or authorized. Publisher/distribution rights for public samples are unresolved.
- **Unresolved:** final product name; target initial browsers/devices (proposed current Chromium desktop, Android Chrome, iOS Safari); representative Persian novels, unusual encodings, mixed-page samples, and screen-reader access expectations.
- **Unresolved:** hosting region, provider availability from the intended user location, privacy/retention terms, provider/model choices, and actual quality/cost. No price or availability is assumed current.
- **Unresolved:** account provider, recovery flow, production storage/backup policy, and whether cross-device progress is needed at initial hosted release.
- **Unresolved:** exact monthly/daily spend ceiling, licensed ambient catalog, audio rights, and acceptable generation delays. Proposed defaults are not spending authorization.

These decisions do not block the local Phase 1 implementation. IndexedDB, local-only storage and bilingual UI are established; browser/device acceptance remains untested. Resolve identity/retention before Phase 2 hosted storage, model/budget before Phase 3 live calls, and media rights before Phases 5–6.

## Product quality and evidence

Phase 1 verification covers production build/type checking, local links and source review. The Persian empty library and six-page original fixture were previously visually inspected, but the complete app reading journey, persistence in a real browser, language switching in an open book, mobile layout and failure recovery remain **NOT TESTED**. Computer Use is now prohibited by the user; no browser verification is claimed. Numerical AI/extraction gates remain future work in the [evaluation plan](spoiler-policy.md) and [roadmap](roadmap.md).
