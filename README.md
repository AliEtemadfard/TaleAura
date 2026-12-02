# TaleAura / ai_book

A Persian PDF reader with a Persian/English interface, local text extraction and a grounded reading companion. The original PDF remains the main surface; the companion discusses only the explicitly confirmed reading prefix.

Source: [AliEtemadfard/TaleAura](https://github.com/AliEtemadfard/TaleAura), branch `main`. Completed authorized changes are published under [AGENTS.md](AGENTS.md). Source publication is not deployment.

**Status: Phase 3 implemented (2026-12-02).** **Verified:** production build, original Phase 2 extraction fixture and focused synthetic companion/provider-boundary checks. **NOT TESTED:** live-model quality, browser UI/RTL/LTR/citation navigation, IndexedDB migration/persistence and cross-tab races. Computer Use is prohibited. No live/paid model call or deployment was performed.

## Run locally

Use Node.js **20.18 or newer** and npm, from this repository root:

```powershell
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`. Build and preview:

```powershell
npm run build
npm run preview
```

Preview uses `http://127.0.0.1:4173/`. Keep the same host/port for your library: IndexedDB is origin-specific. Build includes type checking. Dev/build pre-scripts prepare local PDF.js worker resources and license notices. Reading/extraction need no model or key.

## Configure the companion (free API, no Ollama installation)

**Confirmed amendment:** use a free remote API without installing a local model. **Proposed choice, implemented:** OpenRouter with `openrouter/free`, through the existing local relay. The [official free router](https://openrouter.ai/docs/guides/routing/routers/free-router) selects an available free model supporting the requested features. Model selection/Persian quality can vary; this is not a benchmarked model recommendation. [Free usage limits](https://openrouter.ai/docs/api/reference/limits) and capacity apply; do not assume unlimited service or account/region availability.

1. Create an OpenRouter account and [API key](https://openrouter.ai/settings/keys). Keep the key private: do not paste it into chat, source code or `.env.example`. No purchase or paid model is required by this integration.
2. If `.env` does not already exist, copy the example, then edit **`.env`**, not `.env.example`:

```powershell
Copy-Item .env.example .env
```

Keep `TALEAURA_AI_PROVIDER=openrouter` and `TALEAURA_OPENROUTER_MODEL=openrouter/free`. Fill `TALEAURA_OPENROUTER_API_KEY` only in the ignored `.env`. Never use a `VITE_` variable for credentials. The key stays in the Node relay; the browser receives only configuration availability/provider name. Do not overwrite an existing `.env` when updating settings.

3. Run the relay and app in two terminals:

```powershell
npm run companion
```

```powershell
npm run dev
```

The relay binds to `127.0.0.1:8787`; Vite proxies `/api/companion`. Restart the relay after changing `.env`. No model download/GPU/Ollama installation is needed for OpenRouter. Without a key or running relay, localized guidance appears and reading remains available. Submission/retry rechecks availability; no page reload is required after starting the relay.

**Free-only enforcement:** the relay accepts only `openrouter/free` or an explicit available `vendor/model:free` ID, sends zero prompt/completion price caps, and never configures a paid fallback, web/plugin tool or automatic retry. Rate limits get a localized wait/retry message. Never enable billing to work around an application error; service availability is not guaranteed. The API endpoint is fixed HTTPS, not a browser-supplied proxy URL.

**Remote data:** only K-bounded excerpts, the current question and eligible recent chat are sent to OpenRouter and its selected provider; no PDF file is uploaded. The UI discloses this. Routing requests `data_collection: deny` and parameter support; restrictive privacy filtering may leave no endpoint. This is not a zero-retention guarantee: [OpenRouter/provider policies](https://openrouter.ai/docs/guides/privacy/data-collection) and account settings still apply. No account key, live inference, regional availability or model quality was tested; checks use synthetic fetch/provider doubles.

**Optional Ollama:** to keep inference local, set `TALEAURA_AI_PROVIDER=ollama`, set `TALEAURA_OLLAMA_MODEL` to an already installed model and optionally configure the loopback `TALEAURA_OLLAMA_URL`/local-proxy key. Old Ollama-only `.env` files remain supported when no provider selector is present. No automatic fallback sends local prompts to a remote provider.

This remains a **single-user local application**. The browser owns book/K state; the local relay is not a hosted authorization service. Hosting/authentication/server-owned K and deployment remain outside Phase 3.

## Read, confirm and ask

1. Import an accessible-text Persian PDF (50 MiB / 1,000-page limits). Read original pages using navigation, page entry, zoom and fit width. Reopening restores the last rendered view. Persian RTL / English LTR switches preserve book/page and never translate/restyle the PDF.
2. **Book text** below the PDF shows extraction progress and current-page raw/normalized blocks. Processing is incremental; retry failed pages or regenerate a new extraction generation. Closing the reader pauses it; reopening resumes. No OCR or invented text is used.
3. In **Reading companion**, select **I have read through this page**, then explicitly confirm that all PDF pages through it were read. New books start with K=F=(0,0). Opening pages changes only V. Confirmation sets K=(page index+1,0) and F=max(F,K). **Correct reading boundary** can lower K; enter 0 for none. F never authorizes chat. Failed corrections gate assistance until a conservative retry succeeds.
4. Ask a question, use summary/character/relationship shortcuts, or choose **Ask about passage** on a Book text block and then **Explain this passage**. A selection beyond K or from a stale generation is rejected before inference. Names are entered by you, never suggested from unread text. Answers default to Persian, even in the English interface; explicitly ask for English when wanted.
5. Answers show quoted evidence and clickable **PDF page** references; optional printed labels are separate. A click changes V only, with page navigation rather than exact highlighting. Interpretations are labeled; unsupported, ambiguous and future-dependent questions use neutral responses.
6. Summary coverage states how much available confirmed text was supplied. Sampling/missing extraction can limit coverage; excerpts are never advertised as a complete summary. Provider/storage errors offer intentional retry while reading stays available.
7. History is saved per book, up to 100 ordinary turns. Lowering K hides entire turns generated under a larger boundary and excludes them from future prompts. Clear the current book’s conversation separately. Switching books, boundary revisions, regeneration, clear-history epochs and deletion invalidate pending responses. No semantic memory or later-phase character subsystem is added.

## Grounding, storage and limits

- Retrieval reads only the active book/generation and pages at/before K. It clips raw code points before normalization/ranking, including generation-bound partial positions if present; the UI confirms whole pages only. V/F never expand eligibility.
- Lexical matching reuses Phase 2 Persian normalization and nearby context, bounded to 12 passages / 8,000 raw code points. At most four eligible recent turns / 6,000 serialized history code points are included. No embeddings, vector database, whole-book summaries or plot-bearing file metadata are sent.
- Each source retains document/generation, physical page, stable block/window ID and raw offsets. Unknown citation IDs and quotes absent from cited supplied passages are rejected by both client and relay. Exact quote checks establish provenance, **not semantic entailment**; pretrained knowledge/hallucinated interpretation remains a live-model evaluation limitation, not an absolute spoiler guarantee.
- IndexedDB v3 preserves books/PDFs/preferences/V/K/F and Phase 2 extraction stores, adding per-book conversation epochs/history. Incremental extraction, instance/generation write guards and deletion cleanup are retained. Regeneration clears chat and invalidates partial offsets conservatively; original PDF bytes are unchanged. Browser migration/race behavior remains NOT TESTED.
- PDF.js raw items/native coordinates, ordered raw text, normalized text and explicit length-changing code-point maps remain separate. Single-column ordering can fail on columns, tables, marginalia, mixed direction or unusual encodings. Non-horizontal pages are excluded from companion retrieval. Precise highlighting is not implemented.
- The relay has one concurrent request, a 90-second provider timeout and no automatic retries. Only bounded eligible excerpts/recent chat are sent to the selected configured provider on submission. No document/prompt/key logging or server chat storage is added; optional credentials remain relay-only. No model HTML or external links are rendered.
- Browser storage cleanup/private mode/quota eviction can remove the library; retain original PDFs. Reopening/reloading needs the local app server; no PWA/cloud-sync/offline-installation promise. No images, audio, OCR, translation learning, agents, paid calls or deployment.

## Verification

```powershell
npm run check:extraction
npm run check:companion
npm run build
```

**Verified:** original Persian PDF extraction (6 pages, 16 blocks, 45 mapped items), original items/coordinates/raw spans, stable IDs and length-changing normalization. Focused companion tests use synthetic text and a clearly test-only provider double: K-before-ranking/partial spans, V/F independence, other-book isolation, backward history gating, citation/quote allowlists, deferred stale delivery and actual local HTTP missing-configuration/origin checks. Remote-adapter tests use a synthetic fetch double to check the fixed API URL, server-only authorization, JSON format, free-only model restriction, zero price caps and rate-limit mapping; they never call a live provider. Production build includes type checking. No test framework was added. Local document links, UTF-8/Persian strings and publication exclusions were reviewed.

**NOT TESTED:** browser rendering/interaction, Persian/English RTL/LTR/mobile layout, citation navigation/focus, IndexedDB upgrade/persistence/restart/deletion/cross-tab races, responsiveness, real OpenRouter/Ollama model quality or account/region access, claim-level grounding/spoilers and latency. CLI success is not browser or live-model evidence. The Phase 2 extractor remains unchanged; its reader integration is build-checked, not manually exercised.

## Documents

| Document | Purpose |
| --- | --- |
| [Product](docs/product.md) | Confirmed scope and journeys |
| [Design](docs/design.md) | Reader, text and companion surfaces |
| [Architecture](docs/architecture.md) | Local schemas, retrieval, relay and lifecycle |
| [Spoiler policy](docs/spoiler-policy.md) | V/K/F, enforcement and future release gates |
| [Roadmap](docs/roadmap.md) | Delivered Phases 1–3; later phases remain planned |
| [Fixture notes](tests/fixtures/README.md) | Original authorized extraction fixture |

Dependencies stay pinned. [Vazirmatn notice](apps/web/public/licenses/Vazirmatn-OFL.txt) and [PDF.js notice](apps/web/public/licenses/PDFjs-LICENSE.txt) are retained. Secrets, private PDFs, extracted novels, chat, local tooling, dependencies and build output are excluded from publication; the original fixture is the sole permitted tracked PDF.
