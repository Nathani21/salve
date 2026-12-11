import type { KeyValueStore } from '../lib/storage.js';

/** Where localStorage is looked up: the window in the browser, a fake object in tests. */
export interface StorageScope {
  readonly localStorage?: KeyValueStore | null;
}

/**
 * The browser's localStorage, or null where it can't be used: missing, or blocked so that
 * even reading the property throws (some privacy settings do that).
 */
export function browserStore(scope: StorageScope = globalThis as StorageScope): KeyValueStore | null {
  try {
    return scope.localStorage ?? null;
  } catch {
    return null;
  }
}
