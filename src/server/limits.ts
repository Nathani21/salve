/**
 * Rate limits, so one visitor (or a script) can't use up the free Gemini quota that
 * every visitor shares. The checks themselves are passed in (Upstash in production,
 * fakes in tests), so the rules here are tested without a database.
 */

export type LimitName = 'visitor' | 'minute' | 'day';

/** The limits, kept under Gemini 3.1 Flash-Lite's free tier (15 requests a minute, 500 a day). */
export const RATE_LIMITS = {
  /** Each visitor: 20 messages per 10 minutes (sliding window). */
  visitor: { count: 20, window: '10 m' },
  /** Everyone together: 12 a minute. */
  minute: { count: 12, window: '1 m' },
  /** Everyone together: 400 a day. */
  day: { count: 400, window: '1 d' },
} as const;

/** What a limit check reports (the shape @upstash/ratelimit's `limit()` returns, trimmed). */
export interface LimitResult {
  success: boolean;
  /** When the window resets, in milliseconds since 1970. */
  reset: number;
}

export interface LimitCheck {
  name: LimitName;
  /** Whether this limit counts per visitor or for everyone together. */
  scope: 'visitor' | 'everyone';
  limit(identifier: string): Promise<LimitResult>;
}

export type LimitOutcome = { ok: true } | { ok: false; name: LimitName; retryAfterSeconds: number };

/**
 * Run the checks in order and stop at the first that says no. A check that throws is
 * skipped (fail open): the limits protect a free quota, and Gemini enforces its own caps,
 * so an outage of the limit store must not take the chat down with it.
 */
export async function checkLimits(checks: readonly LimitCheck[], visitor: string, now: number): Promise<LimitOutcome> {
  for (const check of checks) {
    let result: LimitResult;
    try {
      result = await check.limit(check.scope === 'visitor' ? visitor : 'everyone');
    } catch (error) {
      console.error(`chat: rate limit check "${check.name}" failed, allowing`, String(error).slice(0, 200));
      continue;
    }
    if (!result.success) {
      return { ok: false, name: check.name, retryAfterSeconds: Math.max(1, Math.ceil((result.reset - now) / 1000)) };
    }
  }
  return { ok: true };
}

/** The message a visitor sees when a limit says no. */
export function limitMessage(outcome: { name: LimitName; retryAfterSeconds: number }): string {
  switch (outcome.name) {
    case 'visitor': {
      const minutes = Math.ceil(outcome.retryAfterSeconds / 60);
      return `You're sending messages quickly. Please wait ${minutes === 1 ? 'a minute' : `${minutes} minutes`} and try again.`;
    }
    case 'minute':
      return 'Lots of people are chatting right now. Please try again in a minute.';
    case 'day':
      return "salvē has used all of today's free messages. Please come back tomorrow.";
  }
}

/**
 * A short, stable id for the visitor: a SHA-256 hash of their IP address, so the IP itself
 * is never stored. Vercel sets `x-real-ip` and `x-forwarded-for` itself (visitors can't
 * choose them there); without either, everyone shares the id "unknown".
 */
export async function visitorId(headers: Headers): Promise<string> {
  const ip = headers.get('x-real-ip')?.trim() || headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`salve:${ip}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export type RateLimitConfig = { kind: 'off' } | { kind: 'missing' } | { kind: 'upstash'; url: string; token: string };

/**
 * How rate limiting is set up, from environment variables:
 * - `RATE_LIMIT=off`: no limits (local development only)
 * - `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (or the `KV_REST_API_URL` /
 *   `KV_REST_API_TOKEN` names some Vercel integrations use): limits on
 * - neither: "missing", and the chat refuses to run unprotected
 */
export function rateLimitConfig(env: Record<string, string | undefined>): RateLimitConfig {
  if (env.RATE_LIMIT?.trim().toLowerCase() === 'off') return { kind: 'off' };
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL)?.trim();
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN)?.trim();
  return url && token ? { kind: 'upstash', url, token } : { kind: 'missing' };
}
