# Models and connections

**Confirmed and implemented, 2026-12-10:** a separate section in Reading settings selects Codex or the existing API connection and contains the relevant model/account/key controls. The user explicitly limited API setup to NVIDIA and OpenRouter. OpenAI API keys, arbitrary endpoints and paid OpenRouter models are not added. The existing direct ChatGPT text connection remains under an advanced account disclosure.

## Use it

Restart the existing dev/relay processes once to load this feature. Later changes apply immediately and survive restart.

- **Codex CLI:** choosing this connection reuses its saved login or opens the normal sign-in flow. The model picker uses the official CLI catalog, follows pagination, and displays the saved selection. Choosing a compatible model saves it immediately. `gpt-5.6-luna` remains the default. Both low and medium reasoning must be listed; incompatible entries are disabled and rejected server-side. Answers/scenes retain medium effort, cover briefs/image orchestration low. Native artwork remains provider-managed. Missing access never selects another model or requires an automatic login.
- **API key:** choose NVIDIA or OpenRouter, enter/select the exact text model ID and paste that service's key. **Load model list** makes a read-only metadata request; manually entering an ID remains possible if listing fails. **Save API settings** applies the model/key to answers, cover briefs and scene plans. The image provider and its separate credentials are unchanged. A listed or saved model is not a guarantee of JSON-schema compatibility, entitlement, free quota or quality.
- Leave the key field blank to retain the saved key for that service. Saved keys are shown only as present/missing. The reveal button shows only a key just entered in this form. Explicitly selecting **Remove the saved key when saving** disables that API connection after saving. Each service retains its own settings when switching between them.

Saving and listing do not generate content or run a test prompt. OpenRouter still requires `openrouter/free` or an explicit `:free` model, retains zero prompt/completion price caps, and has no paid fallback. Normal explicit story requests and existing new-import cover behavior are unchanged.

## Local API and credentials

`GET /api/companion/settings` returns only provider/model IDs, saved-key booleans and busy state. Origin/Host/JSON-protected `POST /api/companion/settings` accepts either `{codexModel}` or `{provider, model, key?, clearKey?}`. It accepts no filename, endpoint, executable or arbitrary environment key. `POST /api/companion/settings/models` accepts `{provider, key?}`; an unsaved draft key is used only for that metadata request. Responses contain whitelisted IDs, never raw provider/account payloads or credentials.

Production writes only the ignored repository `.env`. A bounded atomic replacement preserves unrelated configuration and comments and removes duplicate assignments for the fields being updated. Key/model values reject control characters and environment-line injection. The writer refuses non-files and symlinks. Write failure leaves the running API model/key unchanged. The deprecated `NVIDIA_API_KEY` alias does not override an explicitly empty `TALEAURA_NVIDIA_API_KEY`. Restart-time environment variables set externally can still take precedence over `.env`, following Node's normal environment loading rules.

The form holds a newly entered key only in transient component state. It never writes localStorage, IndexedDB, URLs, usage metadata or content journals. Successful save clears that input; provider changes discard unsaved keys. New saved keys join both private journals' redaction sets before provider use. Previous keys remain redacted for that relay session. A pending generation/login or concurrent settings mutation blocks changes. Image usage continues through one shared serialized ledger; changing the text service does not recreate or overwrite it.

Official metadata references: [Codex model/list](https://learn.chatgpt.com/docs/app-server), [NVIDIA hosted model catalog](https://docs.nvidia.com/nim-operator/latest/guardrail.html), [OpenRouter models](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties). Metadata calls use fixed endpoints, existing server-side proxy handling, deadlines, response limits and no redirects/retries.

## Verification

**Verified synthetic:** `check:settings` covers hot application, blank-key retention/removal, private metadata, read-only catalogs, free-model filtering, injection/Origin/JSON rejection, generation locks, environment preservation/write failure, selected API answer/cover/scene routing and credential exclusion from journals/ledgers. `check:codex` covers explicit catalog model selection, compatibility rejection, persisted model ID, actual thread/turn routing and unchanged effort/image guards. Production build/type checking and existing companion, cover, scene, ChatGPT, usage, extraction and startup regressions are used for shared behavior.

**NOT TESTED:** browser appearance, RTL/LTR layout, keyboard/focus/password-manager behavior, actual browser persistence/interaction, new live API/Codex model compatibility or continued account access. No real credentials were changed, user-owned relay restarted, new live inference dispatched, paid API fallback enabled or application deployed during implementation.
