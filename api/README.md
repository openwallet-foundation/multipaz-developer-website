# Ask AI API Server

Backend API for the Ask AI widget on the Multipaz developer website. Provides chat (Gemini), text-to-speech (ElevenLabs), and feedback collection (Google Sheets) endpoints.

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
| `FEEDBACK_WEBHOOK_URL` | No | Google Apps Script web app URL for feedback collection |
| `ALLOWED_ORIGINS` | No | Comma-separated allowed CORS origins (default: `http://localhost:3000,http://localhost:3001,http://localhost:3010`) |
| `DAILY_REQUEST_LIMIT` | No | In-memory daily cap on Gemini calls, per instance; invalid requests don't count (default: `300`) |
| `FEEDBACK_LIMIT_PER_MIN` | No | In-memory global cap on feedback requests per minute, per instance (default: `30`) |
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
FEEDBACK_WEBHOOK_URL=https://script.google.com/macros/s/.../exec \
node server.js
```

## Rate limiting

Per-IP limits are enforced by **Vercel's firewall at the edge**, before the function runs. They apply to the Vercel deployment, not to a server run directly (`node server.js`, including the Dockerfile).

| Endpoint | Limit |
|---|---|
| `POST /api/chat` | 20 requests/minute per IP |
| `POST /api/tts` | 10 requests/minute per IP |

Excess requests are rejected with HTTP `429` by Vercel. The app does not store IP addresses and has no per-IP limiter of its own.

Configure or recreate the rules in the Vercel dashboard under **Firewall → Rate Limiting**, or with `vercel firewall rules add` (the `rate_limit` action is not available in `vercel.json`). See Vercel's [rate-limiting guide](https://vercel.com/guides/add-rate-limiting-vercel).

The server also keeps an in-memory daily cap on Gemini calls (`DAILY_REQUEST_LIMIT`, default `300`) and a global in-memory cap on feedback requests (`FEEDBACK_LIMIT_PER_MIN`, default `30`). Both are per instance and reset on cold start; they are backstops, not precise quotas, and they keep no IP addresses. The daily cap can be removed once a quota is configured on the Gemini API key; the feedback cap can go when #131 removes the feedback endpoint.

## Endpoints

### `POST /api/chat`
Streaming chat powered by Gemini. Accepts `{ messages: [{ role, content }] }` and returns Server-Sent Events.

Rather than sending all of `docs-context.txt` (~100k tokens) with every question, `docs-retrieval.js` splits it into sections at startup and sends Gemini only the ~8 sections that best match the last two user messages (BM25 keyword search, ~3–6k tokens), plus a pinned overview. This keeps requests within the Gemini free tier's per-minute token limit and cuts paid cost by ~20x.

### `POST /api/tts`
Text-to-speech via ElevenLabs. Accepts `{ text: string }` and returns `audio/mpeg` stream.

### `POST /api/feedback`
Feedback proxy — forwards thumbs-up/down ratings to a Google Sheets webhook. Accepts `{ rating: "up"|"down", question: string, answer: string }`.

## Setting Up Feedback (Google Sheets)

1. Create a Google Sheet with columns: `timestamp`, `rating`, `question`, `answer`
2. Open **Extensions > Apps Script**
3. Paste the following:

```javascript
function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var data = JSON.parse(e.postData.contents);
  sheet.appendRow([
    data.timestamp,
    data.rating,
    data.question,
    data.answer
  ]);
  return ContentService.createTextOutput('OK');
}
```

4. **Deploy > New deployment** > Type: Web app > Execute as: Me > Who has access: Anyone
5. Authorize when prompted
6. Copy the web app URL and set it as `FEEDBACK_WEBHOOK_URL`

### Privacy

Feedback collection is anonymous. The only data stored is:
- Timestamp
- Rating (up/down)
- The question and answer text

No personally identifiable information is collected — no IP addresses, user identities, cookies, or tracking IDs.
