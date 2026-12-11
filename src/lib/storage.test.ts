import { describe, expect, it } from 'vitest';
import { chatKey, loadJson, removeKey, saveJson, type KeyValueStore } from './storage.js';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

/** A store whose every call throws, like blocked storage or a full quota. */
const brokenStore: KeyValueStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota exceeded');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

describe('storage', () => {
  it('saves and loads JSON', () => {
    const store = memoryStore();
    expect(saveJson(store, 'k', { a: [1, 'ā'] })).toBe(true);
    expect(loadJson(store, 'k')).toEqual({ a: [1, 'ā'] });
  });

  it('returns null for nothing saved and for broken JSON', () => {
    const store = memoryStore();
    expect(loadJson(store, 'missing')).toBe(null);
    store.data.set('k', '{not json');
    expect(loadJson(store, 'k')).toBe(null);
  });

  it('removes a key', () => {
    const store = memoryStore();
    saveJson(store, 'k', 1);
    removeKey(store, 'k');
    expect(loadJson(store, 'k')).toBe(null);
  });

  it('never throws when storage fails or is missing', () => {
    expect(loadJson(brokenStore, 'k')).toBe(null);
    expect(saveJson(brokenStore, 'k', 1)).toBe(false);
    expect(() => removeKey(brokenStore, 'k')).not.toThrow();
    expect(loadJson(null, 'k')).toBe(null);
    expect(saveJson(null, 'k', 1)).toBe(false);
  });

  it('keys conversations by scene', () => {
    expect(chatKey('in-foro')).toBe('salve:chat:in-foro');
  });
});
