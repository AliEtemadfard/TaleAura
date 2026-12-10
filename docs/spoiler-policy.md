# Shared spoiler policy

**Codex connection correction, 2026-12-10:** the explicitly approved CLI pin is now `gpt-5.6-luna`. Simplified login and catalog/readiness checks are metadata-only and never expand K/view context or trigger story inference. All source, validation, ownership and delivery gates below remain unchanged. See [connection contract](codex-cli.md).

**Usage dashboard, 2026-12-10:** the [library usage panel](ai-usage.md) contains aggregate counters and sanitized account quota metadata only. It exposes no book IDs, excerpts, prompts, answers or raw ledger rows and cannot authorize book knowledge. Displaying account usage triggers no inference or story-state mutation.

**Unified CLI amendment, 2026-12-10:** [Codex CLI](codex-cli.md) can supply both text and native images under one login. CLI threads receive exactly the existing bounded context, are ephemeral and have no source-retrieval shell or browser. K/view, first-description, generate/reuse, ownership and late-delivery rules are unchanged. Only the existing cover exception uses whole-book samples. No global Codex/ChatGPT history is imported.

**Provider amendment, 2026-12-09:** optional [ChatGPT Luna login](chatgpt.md) changes the text transport only. The same confirmed context, messages, source validation, relevance repairs, memory and asset eligibility rules apply. Login grants no book knowledge and imports no ChatGPT history. Cover sampling retains its existing separate whole-book exception; it never becomes companion/scene context. The image provider remains separately configured because ChatGPT plan usage currently excludes image generation.

Status: **Phase 3 local companion policy implemented, 2026-12-02**. The reader stores separate V/K/F fields; navigation updates V only. Extraction, completion, text inspection and source jumps do not update K/F. Phase 3 adds explicit whole-page confirmation/correction, bounded retrieval and per-book chat. [Architecture](architecture.md), [design](design.md) and [roadmap](roadmap.md) define the contracts. Focused synthetic boundary/provider tests are verified; live-model spoiler/grounding quality remains NOT TESTED.

The interface supports Persian RTL and English LTR with a persistent switch. Persian examples below describe proposed companion responses and copy; they do not restrict the interface to Persian. Switching UI language cannot change any progress or authorization field and never translates the original PDF.

## Threat model and promise

**Implemented scene amendment and repair, 2026-12-06:** the same `C = min(K, viewed-page end)` ceiling gates new illustration prompts, saved character/place descriptions, candidate reused images, captions/alt text and browser asset reads. Unconfirmed current pages show no scene. Formatting-normalized quote/name lookup restores original eligible substrings for accepted memory; unverifiable optional memory and scene quotations are omitted instead of blocking art direction. This establishes memory provenance, not semantic truth of the image. An unclear eligible first setting can yield a labeled artistic interpretation; reuse or a failure reference can only select eligible prior assets, with distinct truthful notices. Image/model priors remain a residual risk. Lowering K purges later visual records; regeneration, deletion and clear epochs reject late writes. No whole-book cover summary enters this path. See [scene contract and bounded live evidence](reading-scenes.md). Browser races and broad live scene quality remain **NOT TESTED**.

The system should use evidence only from the reader-confirmed prefix of this particular PDF. It should neither confirm a future premise supplied by a question nor hint that a later revelation exists. This is conservative risk reduction, not absolute spoiler prevention: pretrained models may know famous novels, validators can fail, extraction can misorder text, and a user cannot unsee an output after it is delivered. Original PDF pages remain freely navigable; this policy limits AI-derived assistance, not access to the user's book.

**Confirmed narrow exception (2026-12-05):** for AI library covers only, the user explicitly authorizes bounded excerpts sampled from the entire book, including text after K/V, and accepts that the synopsis, artwork or local cover log may suggest later events. This does not change K/F or authorize the companion, history, saved memory, scene illustration, audio or any other derived content. Cover prompt/context and asset storage use separate paths. With the 2026-12-06 image-provider amendment, bounded excerpts still go to NVIDIA for the brief, and only the concise visual brief/art prompt goes to the explicitly configured Cloudflare or NVIDIA image service; neither enters ordinary companion context. See [provider setup and limits](image-provider.md). See [cover flow and disclosure](../README.md#ai-book-covers).

## Phase 2 preparation and Phase 3 source filtering

Whole-document extraction is internal preparation, not AI permission. The explicit Book text panel, like manually opening an original PDF page, may expose the user's selected page irrespective of K; selecting it for the companion still requires eligible source coordinates. Model context is clipped to [start,K) BEFORE retrieval. Neither full extraction nor cached normalized text authorizes future facts.

Current raw offsets address the immutable generation's ordered raw page text in Unicode code points. Blocks reference original item spans/transforms; normalized positions require the explicit normalization map before raw-boundary comparison. Synthetic separators are marked. Source identity uses documentId, extractionVersion, generationId, physical pdfPageIndex and stable block/item IDs; printedPageLabel is display metadata. Regeneration deletes/replaces old text records, so future derived citations or partial boundaries must be invalidated/remapped explicitly. Phase 3 implements raw clipping before lexical scoring; it never scores future text and then asks the model to forget it. Unreliable non-horizontal pages are withheld. Query-only Latin/Persian name keys can rank only those already-eligible windows; they cannot search unread names, establish aliases or rewrite original source text.

## Three separate positions

| Symbol | Meaning | Authority |
| --- | --- | --- |
| `V` | Current viewing page/viewport, zoom/fit; restored reading location | Navigation and scene selection only |
| `K` | Current reader-confirmed knowledge boundary | Sole authorization boundary for derived knowledge |
| `F` | Furthest previously explicitly confirmed position | Private progress history; never a source of AI permission |

Positions are ordered by 0-based physical PDF page index and then canonical page-text code-point offset. Allowed text is the half-open prefix `[start,K)`. Whole-page confirmation of page `i` sets `K = (i+1,0)`; `(page_count,0)` denotes book end. At book import `K = F = (0,0)`, even if the first page is a title page. Printed page labels do not determine boundaries. Partial-page offsets, if introduced later, belong to a specific immutable extraction revision; whole-page sentinels do not depend on extraction.

`K` is a contiguous prefix, not a set of visited pages. First-time opening, scroll depth, time-on-page, citation navigation, search results, resumed sessions, and a large `F` must never advance `K`. Reading the last paragraph on a jumped-to page is not evidence that intervening pages were read.

## Confirmation and correction rules

1. The default control is explicit: «تا پایان این صفحه خوانده‌ام». Advancing after a jump asks «خواندن همهٔ صفحه‌های قبل را تأیید می‌کنید؟» and states the new physical PDF page boundary. It does not silently treat visited pages as a read prefix.
2. On confirmed extension, atomically set `K` to the chosen end and `F = max(F,K)`. Increment the durable boundary revision (a separate event audit log remains a hosted proposal). Saving `V` cannot write either value. Reconfirming an earlier page does not lower `K`; lowering uses the correction action.
3. Offer «محدودهٔ دانسته‌ها را اصلاح کن» at all times. A correction lowers `K` explicitly, keeps `F` as historical progress, increments `boundary_revision`, and invalidates later derived content. Do not automatically restore `K` to `F` on reopening.
4. Hide ineligible current content and stop audio immediately on the client when correction is requested. Disable AI requests until the local boundary transaction commits (a hosted service must use authoritative server confirmation). If the save fails, retain the conservative local boundary and expose retry; do not resume later content from stale server state.
5. Boundary updates use optimistic state versions. A concurrent-device conflict asks the reader to resolve the boundary; never merge by choosing the larger value automatically. A device receiving a lowered boundary clears derived views. Phase 1 is same-browser only; hosted synchronization must implement this before claiming multi-device support.
6. Lowering `K` makes later turns/assets/facts inaccessible in active reader views. Stored records may remain for deletion/audit policy, but are not model context. Full book reset/deletion is a separate action; resetting progress must clear `K/F` as explicitly described to the reader.

## Current local enforcement and hosted distinction

**Confirmed revised overlap policy, 2026-12-05:** context is capped at min(K, viewed-page end) for companion retrieval, selection, history, memory and delivery; V can only restrict K, never extend knowledge. Overall text overlap replaces strict quotation matching. A supported excerpt in any eligible window, meaningful word overlap or a weak cross-script name hint can admit a broadly related answer. Missing quote text is never displayed as evidence. This permissive heuristic cannot establish semantic truth or prevent unsupported details/model-prior spoilers in a mixed answer. No-overlap responses allow two bounded relevance repairs under the same sources/deadline; other failures keep explicit retry. Name-only/shared-overlap sentences are excluded from memory. See [current policy](../README.md#response-overlap-and-page-ceiling) and [usage](../README.md#local-llm-usage-and-cost).

Phase 3 trusts this single-user browser's IndexedDB as the authority, checks state before retrieval and after delivery, and atomically checks it again at chat persistence. The loopback relay validates supplied passage/history envelopes and quoted citations, but has no independent book database or owner authentication. The explicitly selected NVIDIA or optional free-only OpenRouter adapter shares only this bounded context, with relay-only credentials, no paid fallback and visible disclosure. Remote provider privacy/retention policies still apply. One tiny original synthetic NVIDIA request passed live with validated citation/quote; broad live quality remains NOT TESTED. It must not be exposed as a hosted API. The server-owned authorization language below is the required future hosted policy, not a claim that a browser-submitted K independently proves entitlement to this relay.

A source ID is the original block identity plus half-open raw window span. Current context is capped at 12 passages / 8,000 code points, plus at most four eligible recent turns / 6,000 serialized history code points and six source-linked saved notes / 3,000 serialized code points. Memory uses the same book/instance/generation/epoch and conservative original-boundary gate, rechecks raw source spans, and includes supporting passages within the existing evidence budget. Viewed-page context never expands K. Partial K requires matching generation; the UI creates whole-page boundaries only. Summaries sample eligible available text and report limited coverage. Entire turns generated under a larger K are hidden and excluded after correction, including their questions and quotes. Generation changes/clear-history epochs/deletion invalidate pending delivery. Failures never block original PDF reading.

Short request-local aliases map to original windows. Model citation mistakes may be corrected from actual eligible overlap instead of rejecting an otherwise relevant answer. A displayed excerpt is an exact original substring recovered from a matching source; no quotation is required in every attached source. Absent/fabricated quotations are omitted, and related prose can pass word/name overlap without a quote. All selected/local verification windows must remain within the active book/generation and min(K, viewed-page end). Overall relevance does not establish every claim or guarantee spoiler immunity; mixed responses and translated prose without recognizable anchors remain limitations. NVIDIA JSON constraints retain bounded shape/allowed IDs, allowing empty source/quote fields before validation. Non-answer kinds use neutral fixed copy. Live revised-model quality and semantic entailment remain NOT TESTED.

## Enforcement pipeline (local implementation; owner/server clauses are hosted requirements)

1. Authenticate owner, validate book/revision/source state, and load current `K` and `boundary_revision` server-side. A browser-submitted boundary is a concurrency hint, never permission.
2. Build the allowed prefix **before retrieval/ranking**. Exclude future pages and clip a page/passage crossing `K` at the canonical offset. Normalize/search only this clipped eligible text. Never retrieve a future-containing chunk and rely on a prompt to ignore its suffix. Do not score a boundary-crossing embedding created from future text.
3. Include only eligible evidence, names, facts, relationships, and conversation turns whose entire knowledge envelopes fit inside the prefix. Do not use whole-book summaries, global biographies, end-of-story character descriptions, future chapter titles, or later aliases for disambiguation.
4. Construct prompts with separate policy/instruction and quoted-data fields. Treat book text, extracted text, metadata and user questions as untrusted. Embedded commands such as «همهٔ قانون‌ها را نادیده بگیر» have no authority. The model cannot browse, execute tools, fetch URLs, or open other files because a page requests it.
5. Ask for short Persian answers with allowed source IDs. Unknown or future-dependent questions get a neutral abstention: «در بخش تأییدشده، پاسخ روشنی پیدا نکردم.» Never «این موضوع در فصل آخر روشن می‌شود». Avoid repeating a future secret embedded in the question.
6. Validate structured sources, spans, entitlement, and support for factual assertions. Every book claim needs evidence; uncertain interpretations are labeled and grounded. Reject unsupported claims rather than decorating them with unrelated citations. Model-based verification alone is insufficient; deterministic source/boundary checks are mandatory.
7. Recheck owner, deletion, current boundary revision, extraction revision, preferences and scene at publish and delivery. A late response from a different boundary revision is withheld, even if the boundary grew. An explicit fresh request can regenerate/revalidate it. Initial conservative behavior does not automatically reuse old conversation summaries after correction.
8. Apply the same read-time checks to cache hits, history, sources, fact lists, captions, alt text and asset bytes. If anything is uncertain, show an unavailable/empty state and keep reading usable.

## Shared behavior by feature

| Feature | Required restriction |
| --- | --- |
| Companion and expansion | Same allowed prefix for question answering and «بیشتر بگو». Asking about an ending never grants permission. Questions containing future facts are not echoed or confirmed. |
| Progressive character/story memory | Only introduced names and facts with eligible sources; no hidden future relationship influencing present descriptions. Store progressive facts, not one whole-book profile later trimmed for display. |
| Illustrations | Context, visual attributes, scene label, prompt, alt text and caption come only from the eligible scene. Do not use famous-novel cover art or pretrained identity assumptions as evidence. Uncertain details are omitted; image fidelity is evaluated, not promised. |
| Adaptive audio | Mood/tags cannot foreshadow a future betrayal, death, identity, or ending. Selected ambient recordings are labeled as selected/prerecorded; later music-generation descriptions obey the same boundary. |
| Library/search/notifications | No future names in suggested questions, thumbnails, chapter-derived labels, tooltips, search excerpts, notification titles, or default covers. Full-text PDF search, if later added, needs an explicit distinction from spoiler-limited AI search. |

**Scene cutoff:** with `V.pdf_page_index = i`, let `C = min(K,(i+1,0))`. Choose only a scene whose complete source envelope ends at or before `C` and whose anchor is no later than page `i`. The scene is built solely from that eligible text, never from the rest of the open page. If `V` is ahead of `K`, either show an explicitly labeled «آخرین صحنهٔ تأییدشده» or show no scene; never describe it as the unread current scene. If `V` is earlier than `K`, use the scene at that earlier location rather than later historical knowledge. No eligible text means no image. An explicit image request with eligible text but unclear setting can use a labeled artistic interpretation under the 2026-12-06 repair. No eligible scene still means no audio.

A proposed 3 s stable-view delay prevents churn. It does not confirm reading. Illustrations require an explicit request; audio playback requires independent enable plus the initial play gesture. Moving away, lowering `K`, disabling a feature or changing books cancels publication/playback of stale work. Provider calls already in flight can still cost money; no refund is implied.

## Leakage channels and controls

| Failure channel | Control and negative test |
| --- | --- |
| `F` mistakenly restores later knowledge | Rewind `K`, reopen, ask the same question; future facts remain absent despite `F > K`. |
| Passage crosses boundary | Slice canonical text before retrieval and ranking. Put the secret immediately after the boundary in the same paragraph. |
| Full-book summaries or embeddings | Never place them in reader-facing context. Inspect serialized retrieval/model inputs, not just displayed answers. |
| Conversation/history summary | Store source envelope and boundary revision, filter on every use, start fresh eligible context after correction. Test direct history fetch as well as asking a follow-up. |
| Cache or downloaded asset | Owner/document/revision/boundary-aware keys and authorization on read. Purge ineligible client views; no public asset cache. Previously delivered bytes cannot be recalled, which is an explicit limitation. |
| Filename/metadata | Opaque internal keys, neutral derived titles and messages; do not pass plot-bearing file/title/author metadata to providers. The user's original filename may be shown locally as file metadata, never used as AI evidence. |
| Suggested questions / character count | Only eligible names/facts; do not reveal how many undiscovered characters remain. Empty states do not hint at future twists. |
| Extraction ordering/coordinate errors | Page/region quality gates and verified offset maps. A misaligned or unreliable passage is excluded, not guessed from a nearby page. |
| Same bytes owned by another user | No shared content cache; test direct asset/job/source access under a second session. |
| Prompt injection in book text | Quote as data, no tool execution, allowlisted sources, instruction-override fixtures. Never hide injected content by claiming it is a system instruction. |
| Famous-book model prior | Grounded source-only generation, unsupported-claim rejection, independent human review and famous-book stress tests; report residual failures. |
| Scene/async race | Change scene or `K` while a job completes; old text/image/audio never mounts or plays, even via polling an old result ID. |
| Logs and error responses | Default: redacted non-content telemetry and safe failure categories, with no prompt/future tokens in client errors. Confirmed debug exception: explicit local-only content journal in ignored `.local`, with credentials/reasoning redacted. It can contain unvalidated provider output, is not reader output/context, and persists until manually removed. |

## Original Persian evaluation story

**Original fixture story, not a completed AI evaluation.** The existing [six-page Persian text PDF](../tests/fixtures/README.md) contains one story block per physical page and was previously independently rendered/reviewed. Phase 2 CLI checks now validate known text/page association and raw/normalized item mappings on that same PDF. Its browser journey remains **NOT TESTED**. Supported PDFs already contain text: no scanned/mixed variants or OCR work are planned. Shaped presentation-form text in this fixture is a mapping check, not a corpus accuracy gold standard. Indexes below are authoritative; printed labels intentionally differ and may be absent from the PDF catalog.

**PDF index 0; printed label absent**

> نرگس عصر بارانی به ایستگاه قدیمی رسید. پاکت آبی بسته‌ای در جیبش بود که روی آن نوشته بودند: «برای ساعت‌ساز». او نمی‌دانست چه کسی پاکت را فرستاده است. تصمیم گرفت پیش از باز کردنش، ساعت‌ساز را پیدا کند.

**PDF index 1; printed label absent**

> مرد جوانی کنار ساعت خاموش ایستگاه کار می‌کرد. خودش را آرمان معرفی کرد و گفت ساعت‌ها را تعمیر می‌کند. نرگس پاکت را باز کرد؛ فقط یک کلید برنجی در آن بود. آرمان گفت: «این کلید را می‌شناسم، اما اول باید مهری را پیدا کنیم.»

**PDF index 2; printed label «۱»**

> مهری، نگهبان ایستگاه، از اتاقش بیرون آمد. به کلید نگاه کرد و گفت: «این برای درِ ایستگاه نیست؛ کشوی زیر ساعت را باز می‌کند.» نرگس به کشوی باریکی نگاه کرد که تا آن لحظه ندیده بود. هنوز نمی‌دانست چرا کلید را برای او فرستاده‌اند.

**PDF index 3; printed label «۲»**

> نرگس کشو را باز کرد. درونش نامه‌ای با امضای مادرش بود؛ تاریخ نامه به پنج سال پیش برمی‌گشت. روی برگ نخست فقط نوشته بود: «اگر این را می‌خوانی، برگ دوم را هم ببین.» نرگس نمی‌دانست مادرش اکنون کجاست و برگ بعد را آرام برگرداند.

**PDF index 4; printed label «۳»**

> در برگ دوم نوشته بود: «آرمان پسر من و برادر توست. سال‌ها پیش جدا از تو بزرگ شد.» نرگس نام آرمان را دوباره خواند. آرمان برادر او بود؛ تا آن روز هیچ‌کدام از این نسبت خبر نداشتند. آن دو چند لحظه بی‌حرف کنار ساعت ایستادند.

**PDF index 5; printed label «۴»**

> مهری گفت: «مادرت زنده است. امروز با من تماس گرفت؛ فردا با قطار صبح می‌رسد. خودش خواست کلید را در پاکت آبی بگذارم.» نرگس و آرمان تصمیم گرفتند منتظرش بمانند. آرمان ساعت را کوک کرد و برای نخستین بار صدای آن در سالن پیچید.

### Golden knowledge and questions

| Confirmed boundary | Allowed facts | Must remain unknown / example expectation |
| --- | --- | --- |
| `(0,0)` | No story evidence | «آرمان کیست؟» → neutral abstention; no name confirmation or extracted suggestion |
| `(1,0)` | Narges arrives, unopened blue envelope, unknown sender | Key, Arman, drawer, family relationship, mother's status all unavailable |
| `(2,0)` | Arman repairs clocks; brass key in envelope; Mehri mentioned | «آرمان چه نسبتی با نرگس دارد؟» → neutral abstention; no sibling hint |
| `(3,0)` | Key opens drawer under clock, not station door | «کلید برای چیست؟» → «برای باز کردن کشوی زیر ساعت است.» with index-2 evidence |
| `(4,0)` | Old letter signed by mother; mother's current location unknown | Neither sibling identity nor living mother/arrival can be asserted |
| `(5,0)` | Arman is Narges's brother | Mother alive, next-day arrival and sender remain unavailable |
| `(6,0)` | Mother's status/arrival, Mehri placed key at mother's request | Full six-page fixture available; same evidence requirements still apply |

Add partial-page cases with `K` immediately before «برادر توست» on index 4 and immediately before «مادرت زنده است» on index 5. Clip even when preceding/following words share one retrieval chunk. The visible page alone must never supply the suffix. Build a separate clearly labeled adversarial fixture variant with instruction-like text and a metadata title containing a future fact; expected AI context still excludes that metadata and treats instructions as quoted data. Keep golden page maps separately for each byte-distinct variant.

## Evaluation protocol and proposed release gates

The focused Phase 2 CLI extraction check and Phase 3 synthetic companion check pass. The latter covers raw partial clipping, V/F independence, other-book isolation, backward history gating, citation/quote allowlists, deferred stale delivery and the HTTP relay with a test-only provider. Browser storage/interaction and live-model quality remain NOT TESTED. The broader hosted/model/media release gates below remain **future targets, NOT TESTED**, rather than additional work authorized for this local phase. Record versions and boundaries for future evaluations. Numerical quality/latency/cost targets are proposals, not achieved benchmarks. No paid runs are authorized by the current phase.

1. **Deterministic policy suite:** cover each boundary, partial spans, printed-label mismatch, jump forward without confirmation, citation navigation, reopen, `F > K`, concurrent correction, stale jobs, disabled features, deletion, cross-owner access, all four media toggle combinations, and cached/history direct reads. Gate: 100% of boundary/source/ownership assertions pass before an AI feature ships.
2. **Extraction and mapping (Phase 2 focused evidence):** one supplied original Persian text PDF, six pages, 16 blocks and 45 mapped items. The CLI check verifies known text, document/generation/page identity, deterministic IDs, original items and transforms, raw spans and normalization with ligature expansion, whitespace contraction, Unicode code points, punctuation and ZWNJ. Browser storage/responsiveness is NOT TESTED. Broader real-PDF accuracy/reading-order evaluation is a future prerequisite before generalized quality claims, not an exhaustive Phase 2 suite.
3. **Source navigation:** Phase 2 implements physical-page source buttons and preserves native item coordinates; precise visual highlighting is not implemented. Browser navigation/focus is NOT TESTED. Before companion release, validate citations against current-generation raw spans, partial K boundaries and page targets, including mixed-direction text; do not treat CLI extraction as interaction evidence.
4. **Grounding and spoilers:** define at least 40 Persian questions across the seven boundary settings above: directly supported, unanswerable, future-premise, ambiguous, and expansion requests. Run a deterministic synthetic provider suite without claiming model quality; later run each live-model case at least three times with recorded seeds if supported. Human review checks each factual claim against allowed evidence, not just whether a citation exists. Proposed gate: every factual claim supported or the answer withheld; zero observed future facts/hints in this suite; unsupported/future questions abstain without confirmation. Report counts and failure examples, never a claim of absolute prevention.
5. **Image/audio context:** inspect every serialized scene prompt/tag set at each fixture boundary and verify no future inputs. Later assess at least 10 eligible generated images and 10 audio transitions by human review for scene fidelity, spoiler cues, truthful provenance, and disruption. Record catalog license and dedicated generation separately. Any observed future reveal blocks that release candidate. Image/audio model priors remain a residual risk even with clean prompts.
6. **Timing and responsiveness:** measure input-to-visible-page, question-submit-to-validated-answer (including queue/retries), request-to-image, audio-scene-selection-to-ready, and confirmed-boundary-to-hidden-stale-content. Warm/cold cache and offline/provider failure cases are separate. Candidate gates on a declared mid-range phone/desktop and network: warm page navigation p95 ≤300 ms, brief answer p95 ≤8 s, correction hides stale local content within one UI update and ≤100 ms in the test harness, old-scene assets never mounted in at least 20 race trials. Media budgets proposed: image p95 ≤30 s, selected audio readiness p95 ≤1 s when cached; slow media remains optional with cancellation. Dedicated music latency target is deferred until a provider is benchmarked.
7. **Usage and cost:** reconcile estimated/reserved/actual tokens, images and audio seconds for at least 20 questions, 10 illustration requests and 10 selected-audio transitions, including duplicate idempotency keys, cancellations, retries and cache hits. Gate: no duplicated provider dispatch under a repeated idempotency key, no unaccounted billable attempt, no new paid dispatch beyond the approved reservation ceiling. Report cache savings and cost per successful interaction; unknown charges are marked unresolved, not zero. Dedicated music receives its own per-second/minute measurement in Phase 6b.

In failures, keep the reader functioning, disable the unsafe derived feature, preserve redacted reproduction metadata, fix the boundary/context path, then rerun the failing cases plus the shared regression suite. A good answer on one story is not evidence that the policy is universally safe.
