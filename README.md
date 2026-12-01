# ai_book

A local Persian PDF reader with a Persian/English interface. The original book is the main surface: warm paper, ink text, deep green accents, and self-hosted Vazirmatn typography. **The Living Library** remains a working creative direction, not a finalized product name.

Source repository: [AliEtemadfard/TaleAura](https://github.com/AliEtemadfard/TaleAura), default branch `main`. The local project/package identifier remains `ai_book` / `ai-book`. Completed project changes are committed and pushed there under the user's standing instruction; source publication does not deploy the app. See [working rules](AGENTS.md) for publication and private-file exclusions.

**Phase 1 status: implementation and documentation delivered; browser acceptance NOT TESTED (2026-12-01).** Production build and type checking pass. The Persian empty library and original six-page fixture were previously visually inspected. The full reader smoke journey remains **NOT TESTED**; the user has prohibited Computer Use, so no UI automation is attempted. Phase 2 has not started.

## Run locally

Use Node.js **20.18 or newer** and npm. From this repository root:

```powershell
npm install
npm run dev
```

Open the Local URL printed by Vite (normally `http://127.0.0.1:5173/`). For a production build and local preview:

```powershell
npm run build
npm run preview
```

The build runs TypeScript checking followed by Vite. Dev/build pre-scripts copy PDF.js CMaps, standard fonts, WASM resources, and license notices to the local public directory; the worker is bundled by Vite. No API key, account, database, or backend is needed. There is no test framework or test command. Keep a consistent host/port when checking persistence: browser storage belongs to an origin.

## Implemented behavior

- Add a Persian PDF, open it from the library, see its filename/page count/last viewing page, and remove it after confirmation. Exact-byte SHA-256 identity prevents duplicate imports from resetting progress.
- Render original pages with PDF.js, previous/next controls, direct page entry (accepting Persian, Arabic or Latin digits), fit-to-width and bounded zoom. Scanned pages render visually without OCR. Invalid, damaged, password-protected and over-limit imports have localized error states.
- Store PDF blobs, metadata and viewing position in IndexedDB. No PDF bytes are stored in localStorage. Reopening restores the last successfully rendered page and fit/zoom preference. Saving failures leave reading available with a retry action.
- Default to Persian RTL; switch to English LTR from the header or settings. The language is stored in IndexedDB. Switching does not remount the open reader, translate the book, or alter its page layout. UI translations live in [i18n.ts](apps/web/src/i18n.ts).
- Navigation updates only `V`. New records retain separate `K` and `F` at `(0,0)` and `boundary_revision = 0`. No knowledge-confirmation controls, extraction, AI, media controls, or generated placeholders are included.

## Storage and current limits

Everything stays in this browser profile on this device. Clearing site data, private browsing, browser cleanup or quota eviction can remove the library; retain original PDFs. A denied/full store shows a localized error. Reload returns to the library; choose a book to resume its saved page. No cloud synchronization, storage export or cross-tab conflict handling is provided.

Current import limits: **50 MiB and 1,000 pages**. One original page is rendered at a time; backing canvas resolution is bounded to control memory. No font or language detection guarantees are made for arbitrary PDFs. Rendering is visual/canvas-only in this phase: selectable text, PDF screen-reader reading order, printed-page-label extraction and citations are deferred. UI controls are labeled and keyboard-focusable, but full accessibility conformance is **NOT TESTED**.

Once loaded, stored bytes do not need a remote PDF server. This is not an installable/offline-cached application: reopening/reloading requires the local app server. Password-protected PDFs require an unlocked copy. Long/malformed PDF performance, storage failure recovery, mobile layout and actual browser restart persistence remain **NOT TESTED**.

## Verification and remaining Phase 1 work

- `npm run build`: **PASS**, including type checking and worker/assets output. The final source-review fixes are included in the verification run.
- `npm run preview -- --port 4173 --strictPort`: previously started successfully; HTTP `200` confirmed. This is server readiness, not a reader interaction test.
- Persian library: visually inspected in Chrome, including the localized empty state and licensed UI font.
- Original [fixture](tests/fixtures/README.md): six text-bearing pages confirmed structurally, all six independently rendered with PDF.js/native canvas and visually reviewed. This does not verify the app's reader journey.
- Source review fixes: proportional zoom-out from narrow fit mode no longer clamps upward to 50%; zoom actions wait for a valid rendered page, and the saving indicator starts only when a persistence write begins. Browser behavior of these fixes is **NOT TESTED**.
- Local Markdown links and bilingual/phase/boundary terminology have been checked. Product, design, architecture, spoiler policy and roadmap now distinguish implemented Phase 1 behavior from future features.
- Remaining: a manual browser session to import/open the fixture, navigate/direct-jump/zoom/return, reload/reopen at the saved page, switch languages without losing position, inspect a mobile-sized layout, and remove the disposable fixture. Common failure UI and native screen-reader/device behavior also lack browser verification. Computer Use is prohibited; no automated substitute or runtime-success claim is made.

## Project documents

| Document | Purpose |
| --- | --- |
| [Product](docs/product.md) | Requirements, audience, journeys, scope and open decisions |
| [Design](docs/design.md) | Literary visual system, bilingual behavior, future screens and accessibility |
| [Architecture](docs/architecture.md) | Implemented local layer and proposed later backend/AI boundaries |
| [Spoiler policy](docs/spoiler-policy.md) | `V/K/F`, future authorization rules and original Persian story |
| [Roadmap](docs/roadmap.md) | Phase 1 status and sequential phases 2-7 |
| [Working rules](AGENTS.md) | Scope, verification and protection of secrets/private books |

Dependencies are pinned in the lockfile. Runtime license notices are preserved under [public/licenses](apps/web/public/licenses/Vazirmatn-OFL.txt) and copied into the production output. Personal PDFs, local tooling and environment files are ignored. The only permitted tracked PDF is the original reader fixture. Provider, budget, identity, hosting, media rights and retention decisions remain future work; no paid services or deployment are included.
