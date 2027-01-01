# Ask AI API Server

Backend API for the Ask AI widget on the Multipaz developer website. Provides chat (Gemini) and text-to-speech (ElevenLabs) endpoints.

In the current production deployment this runs `server.js` as a single Node function (the Vercel project's framework preset is Node). The former `api/api/*` functions and `api/vercel.json` are not used and have been removed.

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Google Gemini API key for the chat endpoint |
| `GEMINI_MODEL` | No | Gemini model for chat (default: `gemini-3.5-flash`) |
| `GEMINI_FALLBACK_MODEL` | No | Model to try on the last retry when the primary keeps failing (429/5xx or network error), and right away when the primary returns 404 or is too slow to start answering; `none` disables it (default: `gemini-3.5-flash-lite`) |
| `GEMINI_FIRST_CHUNK_TIMEOUT_MS` | No | How long to wait for a model's first chunk before abandoning it: the primary switches to the fallback, the fallback returns an error (default: `15000`) |
| `GEMINI_STALL_TIMEOUT_MS` | No | Ends an answer with an error when the stream sends nothing for this long, instead of waiting for the platform's function timeout (default: `30000`) |
| `GEMINI_THINKING_LEVEL` | No | Gemini 3 thinking level: `minimal`, `low`, `medium` or `high`; higher is slower to start answering (default: `low`) |
| `ELEVENLABS_API_KEY` | No | ElevenLabs API key for text-to-speech |
| `ELEVENLABS_VOICE_ID` | No | ElevenLabs voice ID (default: `JBFqnCBsd6RMkjVDRZzb` — George) |
| `ELEVENLABS_MODEL_ID` | No | ElevenLabs model (default: `eleven_turbo_v2_5`) |
| `ALLOWED_ORIGINS` | No | Comma-separated allowed CORS origins (default: `http://localhost:3000,http://localhost:3001,http://localhost:3010`) |
| `DAILY_REQUEST_LIMIT` | No | In-memory daily cap on Gemini calls, per instance; invalid requests don't count (default: `300`) |
| `PORT` | No | Server port (default: `3010`) |

For production, these are set as **Vercel environment variables** (Settings > Environment Variables in the Vercel dashboard, or via `vercel env add`).

The Docusaurus frontend also requires `ASK_AI_API_URL` set as a **GitHub Actions variable** (repo Settings > Secrets and variables > Actions > Variables) since it's baked in at build time.

## Running Locally

```bash
# Install dependencies
cd api && npm install

# Start the server (minimum — chat only)
GEMINI_API_KEY=your_key node server.js

# Start with all features
GEMINI_API_KEY=your_key \
ELEVENLABS_API_KEY=your_key \
node server.js
```

## Deploying

The API is deployed to Vercel by CI: the [Build and Deploy Ask AI](../.github/workflows/ask-ai.yml) workflow runs on every push to `main` that touches `api/` or a docs content directory (`docs/`, `codelabs/`, `contributing/`, `blog/`), and can be triggered manually (Actions → *Build and Deploy Ask AI* → Run workflow) to redeploy without a new push. Each run:

1. `npm ci` and `npm test` — failing tests block the deploy.
2. Regenerates `docs-context.txt` (`node build-docs-context.js`), so the chat answers from the docs as merged.
3. Deploys `api/` to the Vercel project with the CLI.
4. Smoke-tests the new deployment: `GET /api/chat` and `POST /api/feedback` must return 404, and `POST /api/chat` must stream an answer.

Required repository configuration (Settings → Secrets and variables → Actions):

| Name | Kind | Used for |
|---|---|---|
| `VERCEL_TOKEN` | Secret | Vercel API token (shared with the website deploy in `docs.yml`) — must belong to a user with access to the Ask AI project's team |
| `VERCEL_ORG_ID` | Variable | Vercel team ID (shared with the website deploy) |
| `ASK_AI_VERCEL_PROJECT_ID` | Variable | The **Ask AI** project's ID — not `VERCEL_PROJECT_ID`, which is the website project |

When `ASK_AI_VERCEL_PROJECT_ID` is unset (e.g. on forks), the workflow still tests and builds the context but skips the deploy.

### Break-glass manual deploy

If Actions is unavailable, the CLI equivalent of the CI deploy:

```bash
cd api
node build-docs-context.js
VERCEL_ORG_ID=<org id> VERCEL_PROJECT_ID=<ask-ai project id> \
  npx vercel@latest deploy --prod --yes --token <token>
```

No local `.vercel` linkage is needed (it is git-ignored): the org and project IDs scope the deploy.

### Dashboard-only settings

These live in the Vercel project, not in git. Recreate them if the project ever has to be:

- Framework preset: Node (a single `server.js` function).
- Environment variables: the table above (`GEMINI_API_KEY`, …).
- Firewall rate limits: `POST /api/chat` 20 requests/minute per IP, `POST /api/tts` 10 requests/minute per IP.

## Rate limiting

Per-IP limits are enforced by **Vercel's firewall at the edge**, before the function runs. They apply to the Vercel deployment, not to a server run directly (`node server.js`, including the Dockerfile).

| Endpoint | Limit |
|---|---|
| `POST /api/chat` | 20 requests/minute per IP |
| `POST /api/tts` | 10 requests/minute per IP |

Excess requests are rejected with HTTP `429` by Vercel. The app does not store IP addresses and has no per-IP limiter of its own.

Configure or recreate the rules in the Vercel dashboard under **Firewall → Rate Limiting**, or with `vercel firewall rules add` (the `rate_limit` action is not available in `vercel.json`). See Vercel's [rate-limiting guide](https://vercel.com/guides/add-rate-limiting-vercel).

The server also keeps an in-memory daily cap on Gemini calls (`DAILY_REQUEST_LIMIT`, default `300`). It is per instance and resets on cold start, so it is a backstop, not a precise quota; it can be removed once a quota is configured on the Gemini API key.

## Endpoints

### `POST /api/chat`
Streaming chat powered by Gemini. Accepts `{ messages: [{ role, content }] }` and returns Server-Sent Events.

Rather than sending all of `docs-context.txt` (~100k tokens) with every question, `docs-retrieval.js` splits it into sections at startup and sends Gemini only the ~8 sections that best match the last two user messages (BM25 keyword search, ~3–6k tokens), plus a pinned overview. This keeps requests within the Gemini free tier's per-minute token limit and cuts paid cost by ~20x.

### `POST /api/tts`
Text-to-speech via ElevenLabs. Accepts `{ text: string }` and returns `audio/mpeg` stream.

## Feedback

Answer feedback does not go through this API. The “Something wrong? Report it” link under each answer opens a prefilled public issue using `.github/ISSUE_TEMPLATE/ask-ai-feedback.md`, so the question, answer, and page URL are only sent to GitHub when the user submits the issue.
