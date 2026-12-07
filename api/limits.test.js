const { test } = require('node:test');
const assert = require('node:assert/strict');

// The module reads these at require time; pin the defaults for the assertions.
delete process.env.DAILY_REQUEST_LIMIT;
delete process.env.FEEDBACK_LIMIT_PER_MIN;

const { takeDailyQuota, takeFeedbackQuota } = require('./limits');

test('daily quota allows 300 requests and resets after a day', () => {
  const start = Date.now();
  for (let i = 0; i < 300; i++) {
    assert.equal(takeDailyQuota(start), null);
  }
  assert.equal(takeDailyQuota(start).status, 429);
  assert.equal(takeDailyQuota(start + 86_400_001), null);
});

test('feedback quota allows 30 requests a minute and resets', () => {
  const start = Date.now();
  for (let i = 0; i < 30; i++) {
    assert.equal(takeFeedbackQuota(start), null);
  }
  assert.equal(takeFeedbackQuota(start).status, 429);
  assert.equal(takeFeedbackQuota(start + 60_001), null);
});
