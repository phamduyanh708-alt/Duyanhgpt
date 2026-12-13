# DuyAnhGPT

AI chat web app (React + Vite + Tailwind) with a Node backend proxy and a **dynamic model registry**.
API keys live only in server environment variables and never reach the browser.

## How the model registry works

1. **Discover** – the server calls each configured provider's `GET /models` (on boot and every `REFRESH_HOURS`).
2. **Classify pricing** – a model is `FREE` only when the provider API itself reports `0` prompt + completion price
   (currently OpenRouter). Providers that don't publish pricing (DeepSeek, Gemini, Groq, OpenAI, custom) give `UNKNOWN`.
   Names such as `:free` are ignored. Negative/missing prices stay `UNKNOWN`.
3. **Approve** – an admin approves a model in the dashboard; approval triggers a live streaming test.
4. **Serve** – a model appears in the picker and is routable only if: approved + last test passed + available + (in FREE-ONLY) `FREE`.
   The same gate runs on every `/api/chat` request.
5. **Housekeeping** – models missing from discovery become `unavailable`, then `deprecated` after 3 consecutive misses
   (a failed discovery call never counts). Approved models are re-tested on each refresh; rate-limit headers are recorded.

FREE-ONLY mode (`FREE_ONLY=true`, default) never sends a request, not even a test, to a model that is not verified `FREE`.
For a provider with a documented free tier but no pricing API (e.g. Gemini), an admin can use **Pricing → Verified FREE** on
a model; it is recorded as `FREE (admin)` and is your responsibility to keep accurate.

## Run on Android (Termux), no root

```bash
pkg install nodejs git
git clone <your-repo> duyanhgpt && cd duyanhgpt
cp .env.example .env && nano .env      # set ADMIN_TOKEN and at least one provider key
npm run build                          # builds the frontend (needs internet once)
npm start                              # open http://localhost:8787
```
1. Open `http://localhost:8787`, go to **Model registry**, enter `ADMIN_TOKEN`.
2. **Discover & refresh**, then **Approve + test** models (or "Approve & test 10 verified-free").
3. Back in chat, pick a model from the selector.

Dev mode: `npm run dev:backend` and `npm run dev:frontend` in two Termux sessions (frontend proxies `/api` to :8787).
Tests (no network needed): `npm test`.


## Deploy frontend on Netlify

This repository includes `netlify.toml`. Import the repository in Netlify and use the detected settings: base directory `frontend`, build command `npm run build`, publish directory `dist`. Set the site environment variable `VITE_API_BASE` to the public URL of the separately deployed Node backend (no trailing slash). The backend must also allow the Netlify site origin in `CORS_ORIGIN`. Netlify hosts only the static frontend here; it does not run this Node backend from this configuration. Keep provider API keys and admin secrets only in the backend host environment variables, never in Netlify frontend variables.

## Deploy (GitHub web on Android)

The backend uses a Node filesystem and long-lived SSE streams, so it is **not** a Cloudflare Worker as-is.
Check each host's current free-tier limits and sleep/persistence behaviour yourself before choosing; they change often.

* **Single service (simplest):** push this repo with the GitHub app/web, create a Node web service on a host with a free tier
  (e.g. Render). Build command `npm run build`, start command `npm start`, add the variables from `.env.example`.
  Set `TRUST_PROXY=true`, and **always set `APP_ACCESS_TOKEN` and `ADMIN_TOKEN`** for a public site.
* **Split:** frontend on Cloudflare Pages (root `frontend`, build `npm run build`, output `dist`,
  variable `VITE_API_BASE=https://your-backend-host`), backend as above with `CORS_ORIGIN=https://your-pages-domain`.

Registry data is a JSON file in `DATA_DIR`. Free hosts often have ephemeral disks: the registry is then rebuilt by
discovery after a restart, but approvals and admin pricing overrides are lost. Use a persistent disk or replace
`backend/src/services/registry.js` load/persist with a Supabase adapter.

## Security notes
Keys only in env; request size, message and token limits; per-IP rate limiting; constant-time token checks;
errors never include upstream bodies; admin API disabled until `ADMIN_TOKEN` is set. Chat history is stored in the browser
(localStorage) behind `ConversationStore` in `frontend/src/services/storage.ts` (swap for Supabase later).
File attachments are intentionally not offered: the backend has no upload support.


## Additional model providers

The backend can discover models from Google Gemini, Groq, OpenRouter, SambaNova,
Cohere, Cerebras, Mistral, DeepSeek, OpenAI, NVIDIA NIM, and Cloudflare Workers AI. Add
provider credentials only when you own or are explicitly authorized to use them,
using server-side environment variables shown in `.env.example`. Never commit
`.env` or expose provider secrets in frontend code.

Model discovery reads each configured provider's live `/models` endpoint. Discovery
alone does not prove a model is callable, free, high quality, or available to every
account. Models must be live-tested and explicitly approved by an administrator
before appearing in the public picker. Unknown pricing remains UNKNOWN; do not
label such models free. An administrator may set `FREE_MODEL_ALLOWLIST` only for model IDs whose free-tier access has been independently confirmed for that provider account. This setting does not prove provider-side quota or guarantee uptime. Cloudflare requires both `CLOUDFLARE_ACCOUNT_ID` and
`CLOUDFLARE_API_TOKEN`.


## Deploy all-in-one on Netlify

This repository includes a Netlify Functions adapter for the API. Deploy from the repository root (do not set `frontend` as the Netlify base directory). Netlify serves the Vite frontend and routes `/api/*` to `netlify/functions/api.mjs`. Registry state is persisted in Netlify Blobs.

Set these in Netlify Site configuration → Environment variables: `ADMIN_TOKEN` (required to use the admin API), provider API keys such as `GEMINI_API_KEY` / `OPENROUTER_API_KEY`, and optionally `APP_ACCESS_TOKEN`, `FREE_ONLY`, `FREE_MODEL_ALLOWLIST`. Never put provider keys in frontend variables. The first deploy may require enabling Netlify Blobs for the site.

Netlify Functions are serverless: no persistent local filesystem or always-running scheduler. Use the admin **Discover & Refresh** action when you want to refresh provider catalogs.
