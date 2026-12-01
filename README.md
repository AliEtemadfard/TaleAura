# TaleAura / ai_book

A local Persian PDF reader with a Persian/English interface and page-based text extraction. The original PDF remains the main reading surface. The Living Library is the working literary direction: warm paper, ink, deep green and self-hosted Vazirmatn.

Source: [AliEtemadfard/TaleAura](https://github.com/AliEtemadfard/TaleAura), branch `main`. Local folder/package identifiers remain `ai_book` / `ai-book`. Completed authorized source changes are committed and pushed under the standing instruction in [AGENTS.md](AGENTS.md). Source publication does not deploy the app.

**Status: Phase 2 implementation complete; CLI extraction and production build pass (2026-12-01).** Browser rendering/interaction, IndexedDB migration/persistence/lifecycle and responsiveness remain **NOT TESTED**. Computer Use and browser/native UI automation are prohibited. Phase 3 companion work is upcoming and has not started.

## Run locally

Use Node.js **20.18 or newer** and npm. From the repository root:

```powershell
npm install
npm run dev
```

Open Vite's printed Local URL (normally `http://127.0.0.1:5173/`). Build and preview:

```powershell
npm run build
npm run preview
```

The build includes TypeScript checking. Dev/build pre-scripts prepare local PDF.js CMaps/standard fonts/WASM and license notices; Vite bundles the worker. No account, key, backend or database server is needed. Use a consistent host/port: browser data belongs to an origin.

## Read and inspect text

1. Add a supported Persian PDF containing accessible text, then open it from the library. View its original pages with previous/next, direct page entry, fit-to-width and zoom. Reopening restores the last successfully rendered page/zoom.
2. Expand **Book text** below the PDF (Persian interface label is in the centralized translations). The compact panel shows saved-page progress and raw/normalized paragraph-like blocks for the current physical page.
3. Use **Show original page** on a block to focus/scroll its original PDF page. Exact visual highlighting is not implemented. Printed labels appear only if the PDF supplies a page-label catalog; they are distinct from physical page indexes.
4. Use **Retry extraction** for unfinished/failed pages or **Regenerate text** to create a fresh generation. Reading does not wait for text completion. Closing the reader pauses processing; reopening resumes from saved pages.
5. Switch Persian RTL / English LTR from the header/settings. Language persists independently; it does not translate or restyle PDF pages or reset the open reader.

The confirmed input assumption is **accessible-text PDFs only**. There is no OCR, scanned-document pipeline or Phase 2A/2B split. Pages without accessible text show an honest empty state; nothing is invented or silently substituted.

## Extraction and source mapping

PDF.js items are retained with original strings, direction, fonts, positions, dimensions and source-array indexes. A practical single-column Persian ordering strategy assembles raw page text, synthetic whitespace markers and paragraph-like blocks. It never reverses strings or rewrites prose.

Normalized text is stored separately: conservative Yeh/Kaf conversion, Arabic presentation-form decomposition and whitespace/line-ending cleanup preserve punctuation, paragraphs, diacritics and ZWNJ. Explicit code-point maps handle changes in length; normalized offsets are never reused as raw offsets.

Every block traces to the PDF's existing SHA-256 identity, extraction/schema/engine versions, generation, zero-based physical page index, original items/spans and native transforms. Blocks never cross pages; neighboring page indexes remain explicit. IDs remain stable within a generation; regeneration intentionally expires them. See [architecture](docs/architecture.md) for exact fields and limitations.

## Local storage and lifecycle

IndexedDB version 2 preserves existing books, PDF blobs, preferences and reading state while adding extraction manifests/pages and book-instance IDs. Completed pages commit incrementally and are reused; duplicate writes use stable composite keys. Removal deletes PDF, metadata and extracted text together. Book-instance/generation guards prevent old sessions from recreating deleted or replaced results. These are implemented guards; browser migration/race behavior remains **NOT TESTED**.

No PDF binaries use localStorage. Everything stays in this browser profile/device; clearing site data, private browsing or quota eviction can remove it. Keep original PDFs. Storage errors are localized with retry guidance. Reload returns to the library; no cloud sync, export or cross-tab notifications are provided.

Navigation writes only V; K/F remain independent. Extraction completion, opening the text panel and source jumps never confirm reading. Whole-book preparation is not authorization to include future content in an AI response. There are no knowledge-confirmation controls or AI features in this phase.

## Limits and verification

- Limits remain 50 MiB and 1,000 pages. Extraction processes one page at a time with yields/current-page priority; unusual dense pages are not benchmarked for responsiveness.
- The ordering heuristic targets ordinary horizontal single-column novels. Columns, tables, marginalia, rotated text, unusual encodings and mixed-direction fragments may be wrong. Paragraph-like blocks are not guaranteed author paragraphs; rotated/non-horizontal text gets a warning.
- The PDF is still canvas-rendered. The text panel is selectable, but neither it nor CLI success proves correct screen-reader reading order or full accessibility.
- The app is not offline-installable: reopening/reloading requires the local app server. No new runtime dependency or test framework was added.

Focused CLI check (no UI automation):

```powershell
npm run check:extraction
```

**PASS:** the supplied original Persian PDF has 6 pages, 16 blocks and 45 mapped items; known text/page association, original-item preservation/coordinates, stable IDs, raw spans and length-changing normalization pass. The utility imports the actual mapping module through existing Vite tooling and does not log or save book contents.

**PASS:** `npm run build`, including type checking. All 39 local document links and scope terminology are checked. The focused CLI utility reuses Vite's existing transpiler; no separate type-check command or test framework is used.

**NOT TESTED:** browser rendering/interactions, panel mobile/desktop layout, IndexedDB upgrade/persistence/resume/deletion races, browser restarts, cross-tab behavior and responsiveness. The earlier Phase 1 Persian empty library and original fixture were visually inspected, but they do not establish these Phase 2 behaviors.

## Documents and next phase

| Document | Purpose |
| --- | --- |
| [Product](docs/product.md) | Accessible-text input, bilingual journeys and current scope |
| [Design](docs/design.md) | Literary interface and compact text panel |
| [Architecture](docs/architecture.md) | Local schema, lifecycle, normalization and source contract |
| [Spoiler policy](docs/spoiler-policy.md) | Independent V/K/F and future boundary filtering |
| [Roadmap](docs/roadmap.md) | Delivered Phase 2 and upcoming Phase 3 |
| [Fixture notes](tests/fixtures/README.md) | Original authorized PDF and focused evidence |

Phase 3 is the reading companion. It must first design explicit knowledge confirmation, K filtering, evidence-grounded answers and safe server-side key/provider handling. No backend, embeddings, provider calls, summaries, character memory, illustration/audio generation, paid APIs or deployment were added here.

Dependencies stay pinned. The [Vazirmatn font notice](apps/web/public/licenses/Vazirmatn-OFL.txt) and [PDF.js notice](apps/web/public/licenses/PDFjs-LICENSE.txt) are retained in source/build output. Private PDFs, extracted novel data, local tooling, secrets, dependencies and build output are excluded from publication; the original fixture is the sole permitted tracked PDF.
