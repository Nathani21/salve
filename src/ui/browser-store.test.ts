import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from '../lib/storage.js';
import { browserStore } from './browser-store.js';

const store: KeyValueStore = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

describe('browserStore', () => {
  it('returns localStorage when it is available', () => {
    expect(browserStore({ localStorage: store })).toBe(store);
  });

  it('returns null when there is no localStorage', () => {
    expect(browserStore({})).toBe(null);
    expect(browserStore({ localStorage: null })).toBe(null);
  });

  it('returns null when even reading localStorage throws (blocked storage)', () => {
    const blocked = {
      get localStorage(): KeyValueStore {
        throw new DOMException('Access is denied', 'SecurityError');
      },
    };
    expect(browserStore(blocked)).toBe(null);
  });
});
