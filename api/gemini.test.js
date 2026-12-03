// Run with: npm test (from api/)
const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.GEMINI_FIRST_CHUNK_TIMEOUT_MS = '50';
process.env.GEMINI_STALL_TIMEOUT_MS = '50';
const { generateStreamWithRetry, StreamTimeoutError } = require('./gemini');

const never = () => new Promise(() => {});
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Fake client: `behaviors` maps a model name to an async generator function
// that receives the request's abort signal.
function fakeAi(behaviors) {
  const calls = [];
  return {
    calls,
    models: {
      async generateContentStream(request) {
        calls.push({ model: request.model, signal: request.config.abortSignal });
        return behaviors[request.model](request.config.abortSignal);
      },
    },
  };
}

async function collect(stream) {
  const texts = [];
  for await (const chunk of stream) texts.push(chunk.text);
  return texts;
}

test('passes a fast primary stream through unchanged', async () => {
  const ai = fakeAi({
    'gemini-3.5-flash': async function* () {
      yield { text: 'a' };
      yield { text: 'b' };
    },
  });
  const stream = await generateStreamWithRetry(ai, { contents: [] });
  assert.deepEqual(await collect(stream), ['a', 'b']);
  assert.deepEqual(ai.calls.map((c) => c.model), ['gemini-3.5-flash']);
});

test('switches to the fallback when the primary sends nothing in time', async () => {
  const ai = fakeAi({
    'gemini-3.5-flash': async function* () {
      await never();
    },
    'gemini-3.5-flash-lite': async function* () {
      yield { text: 'lite answer' };
    },
  });
  const stream = await generateStreamWithRetry(ai, { contents: [] });
  assert.deepEqual(await collect(stream), ['lite answer']);
  assert.deepEqual(ai.calls.map((c) => c.model), ['gemini-3.5-flash', 'gemini-3.5-flash-lite']);
  assert.equal(ai.calls[0].signal.aborted, true, 'the slow primary request is cancelled');
});

test('fails instead of hanging when the fallback is slow too', async () => {
  const slow = async function* () {
    await never();
  };
  const ai = fakeAi({ 'gemini-3.5-flash': slow, 'gemini-3.5-flash-lite': slow });
  await assert.rejects(generateStreamWithRetry(ai, { contents: [] }), StreamTimeoutError);
});

test('ends a stream that stalls partway with an error', async () => {
  const ai = fakeAi({
    'gemini-3.5-flash': async function* () {
      yield { text: 'start' };
      await never();
    },
  });
  const stream = await generateStreamWithRetry(ai, { contents: [] });
  const seen = [];
  await assert.rejects(async () => {
    for await (const chunk of stream) seen.push(chunk.text);
  }, StreamTimeoutError);
  assert.deepEqual(seen, ['start']);
  assert.equal(ai.calls[0].signal.aborted, true);
});

test('keeps a slow but steady stream going', async () => {
  const ai = fakeAi({
    'gemini-3.5-flash': async function* () {
      for (const text of ['a', 'b', 'c']) {
        await delay(30);
        yield { text };
      }
    },
  });
  const stream = await generateStreamWithRetry(ai, { contents: [] });
  assert.deepEqual(await collect(stream), ['a', 'b', 'c']);
});

test('switches to the fallback right away when the primary is not found', async () => {
  const ai = fakeAi({
    'gemini-3.5-flash': async () => {
      throw Object.assign(new Error('got status: 404 Not Found'), { status: 404 });
    },
    'gemini-3.5-flash-lite': async function* () {
      yield { text: 'ok' };
    },
  });
  const stream = await generateStreamWithRetry(ai, { contents: [] });
  assert.deepEqual(await collect(stream), ['ok']);
});
