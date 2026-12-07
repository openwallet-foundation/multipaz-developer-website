// In-memory limits for the Ask AI API.
//
// Per-IP limits are enforced by Vercel's firewall at the edge; see api/README.md
// for the limits and how to configure them. This module keeps no IP addresses
// and talks to no Redis. The daily cap below is per instance and resets on cold
// start; it is a backstop, not a precise quota.
//
// - daily: the Gemini chat cap, until a quota is set on the API key.

const DAILY_MAX = Number(process.env.DAILY_REQUEST_LIMIT) || 300;

const DAILY_LIMITED = { status: 429, error: 'Daily limit reached. Please try again tomorrow.' };

let dailyCount = 0;
let dailyResetTime = Date.now() + 86_400_000;

// Call only once a request is valid and about to reach Gemini, so bad requests
// can't use up everyone's quota. Returns null if the request may proceed, else
// { status, error }. `now` is injectable for tests.
function takeDailyQuota(now = Date.now()) {
  if (now > dailyResetTime) {
    dailyCount = 0;
    dailyResetTime = now + 86_400_000;
  }
  if (dailyCount >= DAILY_MAX) return DAILY_LIMITED;
  dailyCount++;
  return null;
}

module.exports = { takeDailyQuota };
