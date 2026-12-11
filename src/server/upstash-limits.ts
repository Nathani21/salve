import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { RATE_LIMITS, type LimitCheck } from './limits.js';

/**
 * The real limit checks, backed by Upstash Redis (over HTTP, so it works from serverless
 * functions). Kept to wiring only: the rules and their tests are in `limits.ts`.
 * A Redis call that takes longer than `timeout` is allowed through (Upstash's behaviour),
 * so a slow database never stalls the chat.
 */
export function upstashLimits(url: string, token: string): LimitCheck[] {
  const redis = new Redis({ url, token });
  const common = { redis, timeout: 1500, analytics: false } as const;

  const visitor = new Ratelimit({
    ...common,
    prefix: 'salve:visitor',
    limiter: Ratelimit.slidingWindow(RATE_LIMITS.visitor.count, RATE_LIMITS.visitor.window),
  });
  const minute = new Ratelimit({
    ...common,
    prefix: 'salve:minute',
    limiter: Ratelimit.fixedWindow(RATE_LIMITS.minute.count, RATE_LIMITS.minute.window),
  });
  const day = new Ratelimit({
    ...common,
    prefix: 'salve:day',
    limiter: Ratelimit.fixedWindow(RATE_LIMITS.day.count, RATE_LIMITS.day.window),
  });

  return [
    { name: 'visitor', scope: 'visitor', limit: (id) => visitor.limit(id) },
    { name: 'minute', scope: 'everyone', limit: (id) => minute.limit(id) },
    { name: 'day', scope: 'everyone', limit: (id) => day.limit(id) },
  ];
}
