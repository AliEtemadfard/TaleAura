# Free image API setup

**Confirmed, implemented 2026-12-06:** the user requests a free hosted image API and local integration. **Implemented choice:** Cloudflare Workers AI, fixed model `@cf/black-forest-labs/flux-2-klein-4b`, one 1024 × 1024 image per cover. NVIDIA Nemotron still prepares the short visual brief. The 2026-12-06 concise-brief amendment replaces the earlier detailed dossier. No local model installation, domain or Worker deployment is required.

## Free allowance

Cloudflare documents **10,000 Neurons per day** on Workers Free, shared with other Workers AI calls in that account. The allowance resets at 00:00 UTC. On Free, exceeding the allowance fails requests; **Workers Paid can incur charges beyond it**. Keep this account on Workers Free, without upgrading or using prepaid AI Gateway credits. The application cannot determine or enforce the account's billing plan; it makes no upgrade, purchase, fallback or automatic retry. Provider availability, terms and quotas can change. See [official pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).

This is a provider allowance, not a promise of unlimited generation or a locally verified zero invoice. Provider-reported missing cost remains unknown in the usage ledger. Hugging Face's [pricing documentation](https://huggingface.co/docs/inference-providers/pricing) varies across versions and describes limited credits and paid usage; it was not selected as an unlimited free API.

## Create your personal credentials

1. Sign up or sign in at the [Cloudflare dashboard](https://dash.cloudflare.com/). Select your **Free** account. No domain is needed.
2. Open **Workers AI** (the dashboard search can find it), then **Use REST API**.
3. Select **Create a Workers AI API Token**, review its account scope, select **Create API Token**, then copy the token. Use the Workers AI template rather than a global API key. A custom token needs **Workers AI — Read** and **Workers AI — Edit**, scoped to the intended account.
4. On the same REST API screen, copy **Account ID**: 32 hexadecimal characters. This is the account ID, not a zone ID or token ID.
5. In PowerShell, from the project directory, run:

   ```powershell
   npm run configure:images
   ```

6. Paste Account ID when prompted, then paste the API token at the hidden prompt. The helper writes these settings into ignored root `.env`, preserving your existing NVIDIA/proxy settings:

   ```dotenv
   TALEAURA_IMAGE_PROVIDER=cloudflare
   TALEAURA_CLOUDFLARE_ACCOUNT_ID=
   TALEAURA_CLOUDFLARE_API_TOKEN=
   ```

   These blank examples are not credentials. The helper only configures local files and makes no inference request. Keep the real token out of chat, Git, screenshots, command arguments and `VITE_` variables. You can also fill the two existing blank fields directly in your local `.env`.
7. Restart your manually running session with **Ctrl+C**, then `npm run dev`. The agent has not stopped/restarted it. In the library, use **Create AI cover** on a failed or existing book. Previously failed jobs need explicit retry. New PDF imports queue one cover automatically once configured; each request consumes allowance.

The provider's own [REST setup guide](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) documents token issuance. Creating an account/token requires your personal login; this integration cannot issue one on your behalf.

## Contract and troubleshooting

The same fixed adapter now serves [explicit reading-scene requests](reading-scenes.md), with independent K/view-bounded context and local visual descriptions. Both covers and scenes write metadata-only image outcomes/estimates to ignored `.local/image-usage.json`; actual unreported charge/account balance stays unknown. Scene prompts do not enter the separately authorized whole-book cover journal. No extra credentials or automatic fallback are introduced.

The server sends a short art prompt of at most 1,600 Unicode characters, including multipart line endings. Each field is compacted separately (one concept, depicted era, place, useful characters, mood, motifs, colors and at most 280 characters of plot); empty fields are omitted. The model is instructed to finish the visual fields before the short plot, within small character budgets. The server sends this prompt using multipart fields `prompt`, `width=1024`, `height=1024` at `https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`. Fetch supplies the multipart boundary. Four steps are fixed by the model: no `steps`, legacy NVIDIA fields or seed are sent. The [official model announcement](https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/) specifies this contract. The JSON success envelope must contain a bounded base64 PNG/JPEG; the browser additionally decodes/checks 1024-square dimensions before saving.

- **Setup missing:** fill both Cloudflare fields, retain the NVIDIA summary key and `TALEAURA_AI_PROVIDER=nvidia`, and restart the relay. Status never exposes credentials. Blank/incomplete Cloudflare setup cannot silently use NVIDIA images.
- **401 / 403:** check token scope, account selection and service access. An HTML 403 is an access-path/gateway denial, not proof of an invalid token. Regional access has not been verified.
- **429 / exhausted allowance:** wait for the provider's reset; no paid fallback or automatic retry is enabled. Other account usage shares the allowance.
- **Dossier fails before image:** the NVIDIA summary stage still has to work. A Cloudflare image token cannot fix NVIDIA gateway/access errors. Inspect the correlated `brief` versus `image` status in ignored `.local/cover-debug.jsonl`; it contains authorized private book excerpts/prompts, never share it publicly.
- **Network failure:** the existing server-only `TALEAURA_HTTPS_PROXY`, if configured, applies to both remote stages. There is no direct-connection fallback when the proxy fails. Reading stays available.

Legacy NVIDIA image configuration remains available only through explicit `TALEAURA_IMAGE_PROVIDER=nvidia` with its separate image key. The selected companion model, K/V/F policy, cover-only whole-book exception, cancellation/identity gates and private prompt journal are preserved. Only the compact visual brief goes to Cloudflare for its image stage when selected; raw PDF files remain local.

**Prior live connectivity check, 2026-12-06 (before the concise-brief revision):** one short synthetic Persian CLI run received HTTP 200 from NVIDIA and Cloudflare and saved a JPEG that decoded locally at 1024 x 1024. This verifies that one request only; revised-prompt live behavior, visual quality and browser behavior remain **NOT TESTED**. No paid upgrade or deployment.

**Verified:** synthetic CLI checks for the Cloudflare multipart wire format/short prompt, oversized and legacy brief compaction, separate credentials, fixed endpoint, success/error envelopes, quota/auth/network failures without fallback, usage with unknown costs, missing/invalid configuration and private log exclusions; masked setup preserves existing settings and is idempotent on a disposable synthetic file; legacy NVIDIA cover checks; production build, extraction and companion checks. **NOT TESTED:** revised-prompt live behavior, regional reliability, visual quality, browser decoding/rendering/storage, responsive UI and cross-tab/cancellation interactions. See [cover behavior](../README.md#ai-book-covers).

## Unified Codex CLI option

**Implemented, 2026-12-10:** [Codex CLI](codex-cli.md) is an alternative single settings choice/login for both text and native images. In that mode the external credentials and Cloudflare/NVIDIA setup described above are not required. Existing external-provider modes remain available without fallback. Native image capability was checked locally; real CLI image generation and browser behavior are **NOT TESTED**.
