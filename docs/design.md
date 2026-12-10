# Experience and visual design

**Model/key settings, implemented 2026-12-10:** the [Models and connections section](ai-settings.md) separates connection choice from the matching controls: a Codex model picker/account group or a compact NVIDIA/OpenRouter form with model, masked key, saved-key state, explicit removal, save and optional catalog loading. Labels/errors remain centralized Persian/English; key/model inputs use LTR inside the Persian interface. The direct ChatGPT text connection is an advanced disclosure. Original PDF state is untouched. Build and synthetic checks pass; visual layout, focus, mobile interaction and password-manager behavior remain **NOT TESTED**.

**Simplified Codex connection, implemented 2026-12-10:** a primary **Connect Codex for text and images** button selects the service and reuses an existing login or opens the official login page. Pending login can be reopened or cancelled; a visible link handles blocked popups. Connected accounts show refresh/sign-out controls rather than another sign-in button. Checking, signed-in-but-unavailable and ready states are distinct; polling continues through model validation. The approved CLI model ID is displayed as `gpt-5.6-luna`. Browser interaction remains **NOT TESTED**. See [connection details](codex-cli.md).

**Library usage section, implemented 2026-12-10:** [AI usage](ai-usage.md) adds bilingual reported-token/cost cards and an all/today UTC filter. Expandable details contain a service table, provider-reported Codex quota bars/reset times and an explicitly hypothetical Luna text API comparison. Unknown/partial states, account-wide scope and freshness are visible; refresh failures never block reading. Build and synthetic checks pass; actual browser layout, focus, RTL/LTR and responsiveness remain **NOT TESTED**.

**Unified CLI settings, implemented 2026-12-10:** [Codex CLI · text and images](codex-cli.md) is a single service choice and CLI-managed ChatGPT login. Luna text/native images share that connection; separate image controls are unnecessary in this mode. The older direct ChatGPT route is labeled text-only. Usage links and privacy disclosures distinguish Codex allowance from external image quotas. No reader/panel decision changes. Browser rendering and interaction remain **NOT TESTED**.

## Optional ChatGPT settings (implemented, 2026-12-09)

**Confirmed:** add **AI service** to reading settings with **Continue with ChatGPT**, account selection, sign-out and an explicit switch back to the existing configured provider. The UI shows fixed GPT-6 Luna, the task reasoning levels, shared-plan usage, a usage-management link and the separate image-provider limitation. The companion identifies when ChatGPT plan usage is active. The new tab performs official OpenAI login; protected credentials remain in the relay. The first successful connection displays a plan-use confirmation inside settings. Reading position, PDF, language and all existing story decisions are preserved. Browser focus, popup/cookie behavior, RTL/LTR and responsiveness remain **NOT TESTED**. See [integration details](chatgpt.md).

Status: **Phase 3 companion, explicit boundaries, Phase 2 text panel, AI covers and the scoped on-demand scene gallery/visual-description memory implemented**. Broader character analysis and audio remain proposed. Reader/panel interactions, language switching, mobile layouts and accessibility remain **NOT TESTED** in-browser. Computer Use is prohibited. Confirmed scope is in [product](product.md).

## On-demand scene gallery (implemented, 2026-12-06)

The **Story atmosphere** reader action opens a dark moss-green gallery, mutually exclusive with the companion rail. Its explicit scene button starts model work; opening/navigating does not. The original PDF stays available beside it, with the gallery below on narrow screens. A square image has a generated badge, Persian caption, enlarge dialog, source-page controls, visual-description memory and usage/privacy disclosures. Empty/pending/unconfirmed/stopped/error states have centralized bilingual copy; reduced motion removes the pending animation. Closing cancels and returns focus to the launcher. New pages remove the previous selection immediately. This is a design implemented in code, not visually verified. See [behavior and limitations](reading-scenes.md).

**Confirmed repair:** an explicit eligible request now ends in a generated image or prior-image reuse when providers respond successfully. No-change copy accompanies reuse; unclear first settings get a labeled artistic interpretation. A previous eligible illustration remains a reference during checking and can remain on an actual provider failure with an explicit unconfirmed-fit notice. No failed request is mislabeled as scene continuity. Legacy empty caches are bypassed. Optional note/quote formatting errors no longer replace useful artwork with a generic validation error. Browser presentation remains **NOT TESTED**.

## Reader-first redesign (implemented, 2026-12-05)

**Confirmed:** replace the plain, explanation-heavy UI with a quiet reading room and an on-demand companion. **Proposed design choices, implemented:** warm off-white surfaces, moss-green controls, restrained terracotta accents, five deterministic typographic fallback cover treatments, and a compact spark avatar. Fallback covers use only the existing filename-derived title and document hash; generated artwork is a separate amendment below. Neither is original publisher artwork.

The library has a last-opened-book continuation card, title/filename search, recent-import/title sorting and a responsive cover grid. The thin position bar represents V (viewing position), never confirmed reading or K/F. Import/storage guidance is in an expandable footer and settings; validation errors still appear when relevant. No placeholder titles or invented reading statistics are shown.

The reader gives the original PDF the primary surface, with page navigation and a companion launcher on its bottom edge. Zoom/fit explanations live in the display menu. Book text opens from the text icon and shares the existing reading column; its extraction component stays mounted while hidden. Fit-width limits the displayed original page to 900 CSS pixels on large screens, maintaining its aspect ratio; numeric zoom remains available. This scales the original canvas and does not restyle/reflow its contents. Same-page resizing/zoom retains the old canvas until its replacement is ready and restores a proportional scroll anchor; actual browser anchor behavior remains NOT TESTED.

The companion starts hidden and opens beside the book on screens above 900 px. At narrower widths it opens below the still-available reading surface and scrolls into view only after an explicit open/passage action. It is an ordinary region, not a blocking modal. Closing returns focus to the launcher. Escape inside the region closes it; Ctrl/Command+Enter submits a question while ordinary Enter inserts a newline, respecting input composition. Explicit Stop aborts the active request. Closing preserves the draft/session and does not submit or retry anything.

A short provider/excerpt-sharing disclosure and the confirmed physical-page boundary remain visible in the companion. Range controls, full privacy explanation, memory counts and session details open on request. New books show a confirm-reading action; its separate form still asks about every page through the proposed boundary. Clear-chat/memory lives in a conversation menu with a separate confirmation. Source buttons, optional quote evidence and summary coverage remain intact. Private-debug mode has a compact disclosure with the full existing notice behind it. The composer stays at the panel edge while conversation/history scroll independently. Selecting an extracted passage opens the companion and closes text inspection without authorizing the passage.

**Verified:** production build including TypeScript, original six-page extraction fixture and synthetic companion/provider checks. **NOT TESTED:** visual rendering, real keyboard/focus/scroll interactions, RTL/LTR layout, touch/phone keyboard, responsiveness and browser storage. No Computer Use, inference call, new dependency or storage migration was introduced for this redesign.

## AI cover amendment (implemented, 2026-12-05)

**Confirmed:** the user permits whole-book context and possible story hints for covers. Newly imported PDFs queue one cover, with quiet pending/cancel status below the library card. Existing books offer creation; completed covers expose explicit regeneration and context coverage in details. Errors stay on the card and never block opening/reading the original PDF. No generated sample is substituted for a failed request.

**Confirmed revised brief, implemented 2026-12-06:** Nemotron builds a short visual brief from bounded excerpts distributed through the book, replacing the former detailed dossier. A compact focal concept, depicted era (distinct from publication date), place, useful characters, mood, motifs and colors precede a short Persian plot (at most 280 Unicode characters). The prompt sent to Cloudflare FLUX.2 klein 4B or legacy NVIDIA FLUX.1-schnell stays below 1,600 Unicode characters, including multipart line endings. Oversized/legacy briefs are compacted per field. The user still permits ending spoilers. Exact-quote and lexical-overlap checks no longer block a usable image; partial dossier fields are accepted. Malformed JSON, provider failures, cancellation and ownership safeguards still apply. The model must be honest about sampling coverage and avoid unsupported details.

**Other implemented design choices:** The selected image model produces square artwork composed for a portrait crop; CSS layers the existing title separately over a darkened edge. The main subject should remain centered, with negative space, no model lettering and no collage. This is a prompt/design goal, not a verified quality guarantee. Generated provenance, whole-book spoiler warning, excerpt-sharing disclosure and long-text sampling notice use centralized Persian/English keys. The private `.local/cover-debug.jsonl` includes the exact brief request with excerpts, visible returned text, rejection category and full final image prompt. It contains book excerpts and may reveal plot until manually deleted; credentials, reasoning and image bytes are excluded. Cover content never enters the companion. Original PDF typography is untouched.

**Verified:** production build and synthetic pipeline checks. **NOT TESTED:** actual generated composition, crop/title legibility, RTL/LTR rendering, responsive layout, focus, cancellation and IndexedDB behavior. See [setup and limits](../README.md#ai-book-covers).

## Current Phase 1 surfaces

The app implements the library, local import status/errors, original-page reader, deletion confirmation and a small reading-settings dialog. Both header and settings expose one Persian/English language switch; labels are not displayed twice. The switch persists in IndexedDB and updates the document's language/direction without remounting the open reader. Translations, tooltips, errors and accessible names share stable keys in [i18n.ts](../apps/web/src/i18n.ts).

The reader retains previous/next, physical-page entry, fit-to-width and zoom. Phase 2 adds the text panel below. Phase 3 adds knowledge confirmation/correction and a companion panel. The 2026-12-06 scene amendment adds an explicit image gallery, visual descriptions and image-usage summary. UI text-size controls, fit-to-page, broader character panels and audio remain future proposals.

## Phase 2 Book text panel

A hidden-by-default **Book text** section opens from the reader text icon, below the original PDF within the reading column, and never overlays it. All new copy is centralized in Persian and English. The opened section shows saved-page progress; opening it exposes Raw text / Normalized text toggles, physical page index + 1, an optional catalog printed label, paragraph-like blocks, retry and regeneration. Progress reflects committed pages, not estimated percentages.

Processing starts on opening a book and yields between pages even if this panel stays collapsed. Source buttons set the physical page and focus/scroll the original viewport, with no precise highlight claim. Body text remains Persian with automatic text direction even when controls use English; interface settings never restyle the PDF.

Completed text is reused; unfinished work resumes on reopen. Retry attempts unfinished/failed pages; regeneration invalidates the old generation. A page with no accessible text has an honest empty state, with no OCR suggestion. Storage/session errors have localized retry guidance, while reading remains available.

The panel uses the paper/green/border tokens, a bounded scrollable text area, a keyboard-operable opener, labeled progress and pressed toggle states. Controls wrap at narrow widths. Its browser interaction, responsiveness and persistence are **NOT TESTED**; CLI extraction is not evidence of those properties.

## Phase 3 companion panel

An on-demand companion region beside the PDF (below it on narrow screens) contains a visible physical-page boundary. Expanding that boundary exposes explicit read-prefix confirmation and correction (0 means no confirmed text); the conversation menu exposes per-book clearing. A confirmation previews all pages through the current page; navigation/source buttons never change K/F. A correction hides chat immediately during the durable write; failure keeps assistance gated, with an explicit conservative retry.

The composer has a labeled multiline input, send/loading/duplicate protection, localized failure and intentional retry. Summary, passage explanation, character and relationship shortcuts are available; names are entered by the reader, never suggested from future text. Book text offers **Ask about passage** using source coordinates, not arbitrary pasted selection. An out-of-bound/stale selection is rejected before a model request. The companion defaults to Persian responses irrespective of interface language; explicit requests for English are supported.

Answers render plain text (no model HTML/Markdown links), optional interpretation labels, optional original-source excerpts and related PDF-page buttons with separate printed labels. No precise highlight is claimed. Summary coverage always states selected/available characters and available/confirmed pages; missing or sampled text has an explicit limited-coverage notice. Later history is neutrally gated after correction or rewinding the viewed page; pending responses expire on book, boundary, generation or conversation changes. Missing provider/relay configuration is honest and leaves reading usable. Remote NVIDIA and OpenRouter modes visibly identify the selected service and disclose excerpt/question/recent-chat sharing; local Ollama stays optional. The optional companion help shows the viewed physical PDF page and eligible saved-note count, with a Persian/English explanation that relevant confirmed passages and saved notes are reused for questions. Clear conversation explicitly clears memory too. Answer-validation guidance distinguishes format/schema, overlap and truncation failures (legacy source/quote messages remain compatible) without blaming the question or API key. Displayed evidence is exact original PDF-extracted text, including its original whitespace or letter forms after conservative source-map lookup; related paraphrases can pass word overlap without a quotation, and unfound quote text is omitted. Related sources are not a claim-level semantic guarantee. Unknown/ambiguous name references use a normal clarification, suggesting the spelling in the PDF or selecting the relevant passage; possible Latin/Persian spelling matches are retrieval hints, never confirmed identities. Quota and credential failures have centralized bilingual guidance without paid fallback. HTML HTTP 403 responses have separate gateway/access-path guidance; they do not establish an invalid key or missing account permission, and upstream error bodies never appear in the interface. Browser layout, focus, RTL/LTR and interaction remain **NOT TESTED**. The tables below retain broader proposed design targets; response expansion, broader character analysis and audio remain future work; the scene-gallery amendment above is implemented. The redesign implements companion open/close, explicit request stopping and the composer shortcut.

## Local debug capture

**Confirmed, implemented:** an opt-in local journal captures requests, returned/rejected answers, validation outcomes and client-reported presentation. The companion shows a centralized Persian/English notice when logging is enabled or unavailable. After guarded persistence, it reports prepared turns; a post-commit effect reports current DOM text for eligible visible turns and pending/error messages, with additional reports when evidence is expanded. These reports are best effort and are not screenshots or browser acceptance evidence. Debug capture does not reveal rejected raw output in the normal reader. Logs remain private and ignored; details are in [README](../README.md#private-companion-debug-log). Actual browser capture remains **NOT TESTED**.

## Direction and hierarchy

The Living Library suggests an editorial reading room: warm paper surfaces, ink text, deep green controls, restrained grain on the outer shell, and a quiet edge shadow. It is not the final product name. The original book occupies the strongest, largest surface; the companion reads like a marginal note. No oversized chat composer, neon gradient, ornamental bookshelf, persistent animation, or texture behind small text.

The PDF retains its own fonts, page color, layout, and images. Interface font, font size, and surface preferences do **not** reflow or restyle PDF content. PDF zoom/fit changes scale only. A future reconstructed reading format would be a separate feature requiring a new specification.

## Color tokens

| Token | Value | Role |
| --- | --- | --- |
| `paper` | `#F7F6F2` | Main shell |
| `surface` | `#FFFEFA` | Menus, companion, cards |
| `ink` | `#293A33` | Primary text |
| `muted-ink` | `#647068` | Secondary labels; never faint placeholders |
| `green` | `#2C5142` | Primary action, links, selected indicator |
| `on-green` | `#FFFEFA` | Text on green |
| `control-border` | `#9DA89C` | Essential outlines and separators |
| `wash` | `#EAF0E8` | Selected panel/background, paired with ink |
| `error` | `#963C32` | Error text and icon with explicit label |
| `warning` | `#795013` | Caution and recoverable quality notices |
| `focus` | `#256C9B` | Visible focus ring |

**Proposed accessibility target:** WCAG 2.2 AA for the interface: normal text at least 4.5:1, large text at least 3:1, and essential control/state boundaries at least 3:1. Test actual state combinations, not just tokens. Links have underlines; statuses include words/icons. Use an opaque 3 px focus ring with a contrasting 2 px gap; do not lower text opacity for disabled controls. The relevant standard is [WCAG 2.2](https://www.w3.org/TR/WCAG22/). No conformance claim is made for arbitrary uploaded PDF content.

No dark mode is implemented. A later dark shell must keep the original page unaltered unless the user explicitly selects a separately evaluated rendering filter.

## Typography, language, and rhythm

**Implemented UI font:** self-hosted Vazirmatn, regular 400, medium 500, bold 700, with a system sans-serif fallback. Arabic/Persian and Latin subsets come from the pinned Fontsource dependency. Its [OFL-1.1 notice](../apps/web/public/licenses/Vazirmatn-OFL.txt) is retained and included in build output; see the [upstream source](https://github.com/rastikerdar/vazirmatn). Review licensing again for any changed font/version. Fonts embedded in uploaded PDFs are not redistributed as UI assets.

Use 16 px minimum body/control text, 14 px secondary metadata, 22–28 px screen titles, body line height 1.8, control line height 1.5. Companion prose is right aligned, never fully justified. Limit companion lines to roughly 35–55 Persian characters where space permits. UI text zoom to 200% must not hide actions.

Default to `lang="fa"` / RTL; English selects `lang="en"` / LTR. Use logical CSS properties and isolate filenames/identifiers with bidi isolation. Localize displayed counts with the selected locale; page entry accepts Persian, Arabic and Latin digits. Internal PDF indexes remain machine numbers. Preserve Persian half-spaces and shaping. Navigation has translated text labels («صفحهٔ قبل» / “Previous page”, «صفحهٔ بعد» / “Next page”). Errors are localized rather than exposing raw exceptions. Switching interface language does not translate or reflow the PDF; companion answers default to Persian and honor explicit English requests.

Spacing scale: 4, 8, 12, 16, 24, 32, 48 px. Cards/panels use 12 px radii; small controls 8 px. Main controls target 44×44 px minimum; generous spacing around adjacent page/audio actions. Shadows stay subtle and do not indicate clickability alone. Maximum reader shell width: 1600 px; reading column approximately 640–900 px at desktop, preserving page aspect ratio.

## Responsive layout

| Width | Proposed arrangement |
| --- | --- |
| 360–767 px | One-page PDF canvas at available width with explicit zoom/pan. Compact top bar and bottom navigation above safe-area inset. Companion, character notes, and illustration use named collapsible panels below the page; open one detailed panel at a time. Audio is a compact independent row. No panel automatically covers the book. |
| 768–1199 px | Centered page with optional 280–320 px companion rail if adequate width remains; otherwise use the mobile panel pattern. Illustration opens a collapsible adjacent/below-book surface. |
| 1200 px and up | Centered book, 280–320 px companion rail on inline-end (left in RTL). Optional 240–280 px illustration rail on inline-start when the book still has at least 640 px; otherwise collapse artwork below. Character notes replace companion detail in its rail. |

The shell is designed to avoid horizontal scrolling; only the zoomed PDF viewport pans. The reader renders one page at a time with a bounded backing canvas. The implemented companion rail is 340-390 px above 900 px, with a stacked reading/companion layout below that breakpoint. The cover grid uses four, three and two columns as space narrows. Media rails in the table remain proposals. Responsive behavior is **NOT TESTED** in-browser. A PDF cannot promise text reflow at 320 px: provide fit-width and zoom/pan and report limitations honestly.

## Screen and component specifications

| Surface | Primary content and actions | Important behavior and Persian copy |
| --- | --- | --- |
| Library | Quiet title «کتابخانهٔ من», add-PDF action, book cards with neutral titles and saved PDF page number | «ادامهٔ مطالعه» restores `V`. Cards never show future character names or AI-derived cover spoilers. Empty: «اولین کتابت را اضافه کن.» Delete exposes what will be removed. |
| Import/processing | Local file picker, bidi-isolated filename, size/type validation and incremental text progress | No upload or OCR. Reading is independent from extraction. Show committed-page counts; never invent missing text. |
| Reader | Original PDF, fit-width/fit-page/zoom, page input, previous/next, saved-position state, knowledge-boundary chip | Label physical location «صفحهٔ PDF: ۵ از ۲۰۰» and printed label «شمارهٔ چاپی: ۱» when known. Boundary action «تا پایان این صفحه خوانده‌ام» is distinct from navigation. Show «ذخیره شد» only after persistence acknowledgement. |
| Companion | Heading «همراه مطالعه», known-boundary label, 2-row expandable question input, short answer, citations, «بیشتر بگو» | Starts collapsed/quiet; no unsolicited messages. Submit on button or Ctrl/Command+Enter; Enter permits a newline and respects composition. Pending: «در حال بررسی بخش‌های خوانده‌شده…» with cancel. Empty evidence: «در بخش تأییدشده، پاسخ روشنی پیدا نکردم.» |
| Character notes | Only already introduced names, short progressive facts and relationships, source chips | «تا محدودهٔ تأییدشده». No silhouettes/name placeholders hinting at undiscovered characters. Separate quoted facts from uncertain interpretations; each has provenance. |
| Illustration | Independent toggle, confirmed scene anchor, explicit request, status, collapsible image, source link and alt text | «تصویرسازی این صحنه»; generated label «تصویر تولیدشده با هوش مصنوعی». No asset before consent/request; outdated late results never replace the current scene. Disabled default says «تصویرسازی خاموش است». |
| Audio controls | Independent enable, play/pause, volume, mute, scene label, provenance | «پخش صدای پس‌زمینه». Initial state silent; first play requires a gesture. Selected track label «موسیقی انتخاب‌شده»; prerecorded ambience «صدای ازپیش‌ضبط‌شده»; dedicated model output «موسیقی تولیدشده با هوش مصنوعی». No autoplay after reload. |
| Settings | UI text size, PDF fit preference, motion preference, independent media settings, active boundary correction, privacy/delete actions, usage summary | «اندازهٔ نوشته‌های رابط» has explanatory copy «نوشته‌های داخل PDF تغییر نمی‌کنند.» Boundary correction previews what will be hidden. Usage shows consumed/reserved budget without requiring secret keys in the browser. |

Every toggle has on/off/disabled/focus states. Every async action has idle/pending/cancelled/success/recoverable-error/terminal-error states; repeated clicks do not duplicate jobs. Disabled controls explain why via nearby text. Companion expansion and illustration panels preserve the reading anchor when opened/closed. No raw technical job identifiers appear in the main reading flow.

## Cross-screen states and recovery

**Implemented, 2026-12-05:** keep the existing companion pending state through at most two no-overlap relevance-correction calls. Only the final validated answer or final localized error reaches the conversation; do not flash intermediate overlap errors. Pending copy is centralized in Persian/English and describes preparing/checking the answer. Cancel and reading stay available. The requested usage/cost surface is the readable local `.local/companion-usage.json` file described in the [README](../README.md#local-llm-usage-and-cost); no billing dashboard or browser-accessible file endpoint is added. Browser rendering/interaction remains **NOT TESTED**.

| State | Behavior |
| --- | --- |
| Loading | Skeleton only in the pending region; reserve PDF/image aspect ratio; no shimmer when reduced motion is enabled. Keep navigation controls available for already loaded pages. |
| Empty | Offer one useful action: import a book, confirm reading, or ask a question. Empty media is a neutral surface, never a fake generated sample. |
| Invalid/encrypted/damaged PDF | Explain «این PDF قابل باز کردن نیست.» Unsupported password-protected files receive specific guidance to import an unlocked copy; do not repeatedly parse. Preserve other books. |
| Poor/failed extraction | Reading remains possible. Explain failure or absent accessible text in the selected UI language and offer retry/regenerate. Never fabricate text or suggest OCR. |
| Provider failure or budget limit | In the companion/media surface, explain «همراه فعلاً در دسترس نیست؛ مطالعه ادامه دارد.» Offer retry when eligible. Keep the question locally pending without silently replaying paid calls. |
| Offline | «آفلاین هستید». Continue with available local/cached PDF bytes; uncached pages show retry. AI submission disabled with explanation. No claim that a closed app or evicted local book works offline. |
| Progress save failure | «جای مطالعه ذخیره نشد» with retry; preserve the local pending position and distinguish local save from server sync. Lowering `K` hides later content locally immediately; AI stays disabled until the local boundary transaction commits (server confirmation is required for a future hosted service). |
| Expired session | Preserve reading position locally and show sign-in recovery outside the page. No retry loop exposing another user's data. |
| Changed boundary/scene | Remove ineligible history, notes, images, alt text and audio immediately; cancel pending work; neutral copy «محتوا با محدودهٔ جدید هماهنگ شد». No preview of removed facts. |
| Deleted/local storage evicted | Explain that the PDF must be selected again. Restore only if document identity matches; otherwise create a new record. |

## Accessible interactions and media timing

Use semantic buttons, labels, landmarks, headings, and native controls. Provide a skip-to-book link. Keep tab order logical; citation navigation moves focus to the target page/source and provides a return action. Modal settings/deletion dialogs trap focus and restore it to the invoker; ordinary expandable panels do not trap focus. Escape closes optional overlays, not the book. Page shortcuts apply only outside editable fields and have discoverable labels; do not hijack browser shortcuts.

Use polite live status announcements for page load/extraction completion. The PDF remains canvas-only with localized accessible names. The Phase 2 panel exposes selectable extracted text and page-level source navigation but does not guarantee correct document reading order or full PDF accessibility. Screen-reader behavior needs separate evaluation.

Honor reduced motion: no animated scrolling, fades, parallax, or crossfades when requested; instant scene changes and volume changes are sufficient. Otherwise a single short 120–180 ms panel transition and a 1–2 s audio crossfade are proposed. Audio never carries essential information alone; illustration alt text follows the same spoiler boundary as the image. Volume is user-controlled, and pausing works immediately.

Scene selection uses confirmed text no later than both `V` and `K`, defined precisely in the [spoiler policy](spoiler-policy.md). A proposed 3 s stable-view delay avoids rapid scene churn. Scene changes never cause automatic paid generation. Results for an old scene, obsolete boundary revision, disabled feature, or hidden book are not mounted/played. See [architecture](architecture.md) for stale-result checks and [roadmap](roadmap.md) for timing measurements.
