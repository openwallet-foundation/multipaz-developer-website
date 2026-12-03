// Starts a Gemini stream, retrying when the model is overloaded, rate limited,
// or the network drops, and switching to the fallback model when the primary is
// too slow to start answering.
// Lives outside api/ so Vercel doesn't deploy it as its own function.

// Older models (e.g. gemini-2.5-flash) are closed to new API keys, so keep this overridable.
// gemini-3.8-flash took 85s+ to start answering under load; 3.5 Flash at low
// thinking usually starts within ~5-15s.
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
// Model to try on the final attempt when the primary stays overloaded, or right
// away when the primary isn't available (404). Set to "none" to disable.
const GEMINI_FALLBACK_MODEL =
  process.env.GEMINI_FALLBACK_MODEL === 'none' ? '' : process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
// Doc Q&A doesn't need deep reasoning, and thinking delays the first word.
const GEMINI_THINKING_LEVEL = process.env.GEMINI_THINKING_LEVEL || 'low';

// Under load Gemini can accept a request and then send nothing for a minute or
// more. Past this, the primary model is abandoned and the fallback asked instead.
const FIRST_CHUNK_TIMEOUT_MS = Number(process.env.GEMINI_FIRST_CHUNK_TIMEOUT_MS) || 15000;
// Ends an answer that stops streaming partway, instead of holding the request
// open until the platform's function timeout (300s on Vercel).
const STALL_TIMEOUT_MS = Number(process.env.GEMINI_STALL_TIMEOUT_MS) || 30000;

const RETRY_DELAYS_MS = [1000, 3000];
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const NETWORK_ERROR = /fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class StreamTimeoutError extends Error {}

// Settles like `promise`, unless `ms` passes first: then the request is aborted
// and this rejects with a StreamTimeoutError.
function withTimeout(promise, ms, controller, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new StreamTimeoutError(message));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Opens a stream on `model` and waits for its first chunk, so a model that is
// slow to start fails here, where the caller can still switch models.
async function startStream(ai, params, model) {
  const controller = new AbortController();
  const open = async () => {
    const stream = await ai.models.generateContentStream({
      ...params,
      model,
      config: {
        thinkingConfig: { thinkingLevel: GEMINI_THINKING_LEVEL },
        ...params.config,
        abortSignal: controller.signal,
      },
    });
    const iterator = stream[Symbol.asyncIterator]();
    return { iterator, first: await iterator.next() };
  };
  const { iterator, first } = await withTimeout(
    open(),
    FIRST_CHUNK_TIMEOUT_MS,
    controller,
    `no response within ${FIRST_CHUNK_TIMEOUT_MS / 1000}s`,
  );
  return relay(iterator, first, controller, model);
}

async function* relay(iterator, first, controller, model) {
  for (let next = first; !next.done; ) {
    yield next.value;
    next = await withTimeout(
      iterator.next(),
      STALL_TIMEOUT_MS,
      controller,
      `Gemini ${model} stalled for ${STALL_TIMEOUT_MS / 1000}s mid-answer`,
    );
  }
}

// The SDK reports HTTP errors as "got status: 503 ..."; newer versions also set err.status.
function httpStatus(err) {
  if (err && Number.isInteger(err.status)) return err.status;
  const match = String(err && err.message).match(/got status: (\d{3})/);
  return match ? Number(match[1]) : 0;
}

async function generateStreamWithRetry(ai, params) {
  let useFallback = false;
  for (let attempt = 0; ; attempt++) {
    const isLast = attempt === RETRY_DELAYS_MS.length;
    const model = GEMINI_FALLBACK_MODEL && (isLast || useFallback) ? GEMINI_FALLBACK_MODEL : GEMINI_MODEL;
    try {
      return await startStream(ai, params, model);
    } catch (err) {
      const status = httpStatus(err);
      const message = String(err && err.message).slice(0, 80);
      const onPrimary = GEMINI_FALLBACK_MODEL && model !== GEMINI_FALLBACK_MODEL;
      if (onPrimary && (status === 404 || err instanceof StreamTimeoutError)) {
        useFallback = true;
        console.warn(`Gemini ${model} unusable (${message}); switching to ${GEMINI_FALLBACK_MODEL}`);
        continue;
      }
      const retryable = status ? RETRYABLE_STATUS.has(status) : NETWORK_ERROR.test(`${err && err.message} ${err && err.cause && err.cause.code}`);
      if (isLast || !retryable) throw err;
      console.warn(`Gemini ${model} attempt ${attempt + 1} failed (${message}); retrying`);
      await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }
}

module.exports = { generateStreamWithRetry, StreamTimeoutError };
