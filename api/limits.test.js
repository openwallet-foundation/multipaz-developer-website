const { test } = require('node:test');
const assert = require('node:assert/strict');

// The module reads this at require time; pin the default for the assertions.
delete process.env.DAILY_REQUEST_LIMIT;

const { takeDailyQuota } = require('./limits');

test('daily quota allows 300 requests and resets after a day', () => {
  const start = Date.now();
  for (let i = 0; i < 300; i++) {
    assert.equal(takeDailyQuota(start), null);
  }
  assert.equal(takeDailyQuota(start).status, 429);
  assert.equal(takeDailyQuota(start + 86_400_001), null);
});
