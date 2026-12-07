// In-memory limits for the Ask AI API.
//
// Per-IP limits are enforced by Vercel's firewall at the edge; see api/README.md
// for the limits and how to configure them. This module keeps no IP addresses
// and talks to no Redis. The two caps below are per instance and reset on cold
// start; they are backstops, not precise quotas.
//
// - daily: the Gemini chat cap, until a quota is set on the API key.
// - feedback: a global cap on the Google Sheets feedback proxy, until #131
//   removes that endpoint. It is global, not per IP, so no visitor IP is kept.

const DAILY_MAX = Number(process.env.DAILY_REQUEST_LIMIT) || 300;
const FEEDBACK_MAX = Number(process.env.FEEDBACK_LIMIT_PER_MIN) || 30;
const FEEDBACK_WINDOW_MS = 60_000;

const DAILY_LIMITED = { status: 429, error: 'Daily limit reached. Please try again tomorrow.' };
const FEEDBACK_LIMITED = { status: 429, error: 'Feedback rate limit exceeded. Please try again shortly.' };

let dailyCount = 0;
let dailyResetTime = Date.now() + 86_400_000;
let feedbackCount = 0;
let feedbackResetTime = Date.now() + FEEDBACK_WINDOW_MS;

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

// Call before forwarding feedback to the Google Sheets webhook. Returns null if
// the request may proceed, else { status, error }. `now` is injectable for tests.
function takeFeedbackQuota(now = Date.now()) {
  if (now > feedbackResetTime) {
    feedbackCount = 0;
    feedbackResetTime = now + FEEDBACK_WINDOW_MS;
  }
  if (feedbackCount >= FEEDBACK_MAX) return FEEDBACK_LIMITED;
  feedbackCount++;
  return null;
}

module.exports = { takeDailyQuota, takeFeedbackQuota };
