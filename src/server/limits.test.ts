import { describe, expect, it } from 'vitest';
import { checkLimits, limitMessage, rateLimitConfig, visitorId, type LimitCheck, type LimitName } from './limits.js';

const NOW = Date.UTC(2026, 11, 11, 12, 0);

/** A fake check that records who it was asked about and answers `success`. */
function fakeCheck(name: LimitName, scope: 'visitor' | 'everyone', success: boolean, resetIn = 30_000) {
  const asked: string[] = [];
  const check: LimitCheck = {
    name,
    scope,
    limit: async (id) => {
      asked.push(id);
      return { success, reset: NOW + resetIn };
    },
  };
  return { check, asked };
}

describe('checkLimits', () => {
  it('allows when every check allows, asking per visitor or for everyone', async () => {
    const visitor = fakeCheck('visitor', 'visitor', true);
    const day = fakeCheck('day', 'everyone', true);
    expect(await checkLimits([visitor.check, day.check], 'abc', NOW)).toEqual({ ok: true });
    expect(visitor.asked).toEqual(['abc']);
    expect(day.asked).toEqual(['everyone']);
  });

  it('stops at the first check that says no, with seconds until it resets', async () => {
    const visitor = fakeCheck('visitor', 'visitor', false, 90_500);
    const day = fakeCheck('day', 'everyone', true);
    expect(await checkLimits([visitor.check, day.check], 'abc', NOW)).toEqual({
      ok: false,
      name: 'visitor',
      retryAfterSeconds: 91,
    });
    expect(day.asked).toEqual([]);
  });

  it('never asks the visitor to wait less than a second', async () => {
    const minute = fakeCheck('minute', 'everyone', false, -5_000);
    expect(await checkLimits([minute.check], 'abc', NOW)).toEqual({ ok: false, name: 'minute', retryAfterSeconds: 1 });
  });

  it('skips a check that throws (fail open) and still runs the others', async () => {
    const broken: LimitCheck = {
      name: 'visitor',
      scope: 'visitor',
      limit: async () => {
        throw new Error('Redis unreachable');
      },
    };
    const day = fakeCheck('day', 'everyone', false);
    expect(await checkLimits([broken, day.check], 'abc', NOW)).toMatchObject({ ok: false, name: 'day' });
    expect(await checkLimits([broken], 'abc', NOW)).toEqual({ ok: true });
  });

  it('allows when there are no checks', async () => {
    expect(await checkLimits([], 'abc', NOW)).toEqual({ ok: true });
  });
});

describe('limitMessage', () => {
  it.each<[LimitName, number, string]>([
    ['visitor', 45, "You're sending messages quickly. Please wait a minute and try again."],
    ['visitor', 61, "You're sending messages quickly. Please wait 2 minutes and try again."],
    ['minute', 30, 'Lots of people are chatting right now. Please try again in a minute.'],
    ['day', 3600, "salvē has used all of today's free messages. Please come back tomorrow."],
  ])('%s, %i s -> %s', (name, retryAfterSeconds, message) => {
    expect(limitMessage({ name, retryAfterSeconds })).toBe(message);
  });
});

describe('visitorId', () => {
  const id = (headers: Record<string, string>) => visitorId(new Headers(headers));

  it('is a 32-character hex hash that never contains the IP', async () => {
    const value = await id({ 'x-real-ip': '203.0.113.7' });
    expect(value).toMatch(/^[0-9a-f]{32}$/);
    expect(value).not.toContain('203');
  });

  it('is the same for the same IP and different for another', async () => {
    expect(await id({ 'x-real-ip': '203.0.113.7' })).toBe(await id({ 'x-real-ip': '203.0.113.7' }));
    expect(await id({ 'x-real-ip': '203.0.113.7' })).not.toBe(await id({ 'x-real-ip': '203.0.113.8' }));
  });

  it('prefers x-real-ip, then the first x-forwarded-for address', async () => {
    expect(await id({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1' })).toBe(
      await id({ 'x-real-ip': '203.0.113.7' }),
    );
    expect(await id({ 'x-forwarded-for': ' 203.0.113.7 , 10.0.0.1' })).toBe(await id({ 'x-real-ip': '203.0.113.7' }));
  });

  it('gives everyone without an address the same id', async () => {
    expect(await id({})).toBe(await id({ 'x-forwarded-for': '' }));
  });
});

describe('rateLimitConfig', () => {
  it.each<[string, Record<string, string | undefined>, ReturnType<typeof rateLimitConfig>]>([
    ['nothing set', {}, { kind: 'missing' }],
    ['only a URL', { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io' }, { kind: 'missing' }],
    [
      'Upstash names',
      { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' },
      { kind: 'upstash', url: 'https://x.upstash.io', token: 't' },
    ],
    [
      'Vercel KV names',
      { KV_REST_API_URL: 'https://y.upstash.io', KV_REST_API_TOKEN: 'k' },
      { kind: 'upstash', url: 'https://y.upstash.io', token: 'k' },
    ],
    ['switched off (any case)', { RATE_LIMIT: 'OFF', UPSTASH_REDIS_REST_URL: 'u', UPSTASH_REDIS_REST_TOKEN: 't' }, { kind: 'off' }],
    ['blank values', { UPSTASH_REDIS_REST_URL: '  ', UPSTASH_REDIS_REST_TOKEN: '  ' }, { kind: 'missing' }],
  ])('%s', (_, env, expected) => {
    expect(rateLimitConfig(env)).toEqual(expected);
  });
});
