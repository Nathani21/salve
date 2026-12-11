/**
 * Saving small JSON values in the browser. localStorage can be missing or throw (private
 * modes, blocked storage, a full quota), so every call is wrapped: saving is a bonus, never
 * a reason for the page to break. What comes back is untrusted and must be checked by the caller.
 */

/** The part of the Storage API used here, so tests can pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The browser's localStorage, or null where it can't be used. */
export function browserStore(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The parsed value saved under `key`, or null (nothing saved, broken JSON, or storage unavailable). */
export function loadJson(store: KeyValueStore | null, key: string): unknown {
  if (!store) return null;
  try {
    const text = store.getItem(key);
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/** Save `value` as JSON under `key`; false if it couldn't be saved. */
export function saveJson(store: KeyValueStore | null, key: string, value: unknown): boolean {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Remove what is saved under `key`, ignoring storage errors. */
export function removeKey(store: KeyValueStore | null, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    // Nothing to do: the value simply stays.
  }
}

/** The storage key for a scene's conversation. */
export function chatKey(sceneId: string): string {
  return `salve:chat:${sceneId}`;
}
