import type { Envelope } from "../types";

type Entry = { data: unknown; fetchedAt: number };
const store = new Map<string, Entry>();
const inFlight = new Map<string, Promise<Envelope<unknown>>>();

/**
 * Remember the result of `load` for `ttlMs`.
 * If a later load fails, hand back the last good data marked `stale`
 * so the page can keep showing something instead of going blank.
 */
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, now: () => number = Date.now): Promise<Envelope<T>> {
  const hit = store.get(key);
  if (hit && now() - hit.fetchedAt < ttlMs) {
    return Promise.resolve({ data: hit.data as T, fetchedAt: hit.fetchedAt, stale: false });
  }
  const running = inFlight.get(key);
  if (running) return running as Promise<Envelope<T>>;

  const p = (async (): Promise<Envelope<T>> => {
    try {
      const data = await load();
      const entry = { data, fetchedAt: now() };
      store.set(key, entry);
      return { data, fetchedAt: entry.fetchedAt, stale: false };
    } catch (err) {
      const old = store.get(key);
      if (old) return { data: old.data as T, fetchedAt: old.fetchedAt, stale: true };
      throw err;
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, p);
  return p;
}

export function invalidate(key: string): void {
  store.delete(key);
}

export function clearAll(): void {
  store.clear();
  inFlight.clear();
}
