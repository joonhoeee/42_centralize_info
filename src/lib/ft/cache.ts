import { FtError } from "./client";
import type { Envelope, ErrorKind } from "../types";

type Entry = { data: unknown; fetchedAt: number };
type Failure = { err: unknown; kind: ErrorKind; at: number };

// Kept on globalThis so a hot reload in development does not throw away what was loaded
// (the student list alone takes about half a minute to load again).
type Maps = {
  store: Map<string, Entry>;
  failures: Map<string, Failure>;
  inFlight: Map<string, Promise<Envelope<unknown>>>;
  generation: Map<string, number>;
};
const holder = globalThis as unknown as { __ftCache?: Maps };
const { store, failures, inFlight, generation } = (holder.__ftCache ??= {
  store: new Map(),
  failures: new Map(),
  inFlight: new Map(),
  generation: new Map(),
});

/** After a failed load, wait this long before asking 42 again (so a broken 42, or a typo'd login, is not hammered). */
const RETRY_AFTER_MS = 30_000;

function answerAfterFailure<T>(key: string, failure: Failure): Envelope<T> {
  const old = store.get(key);
  if (old) return { data: old.data as T, fetchedAt: old.fetchedAt, stale: true, staleReason: failure.kind };
  throw failure.err;
}

/**
 * Remember the result of `load` for `ttlMs`.
 * If a later load fails, hand back the last good data marked `stale` (with the reason)
 * so the page can keep showing something instead of going blank.
 */
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, now: () => number = Date.now): Promise<Envelope<T>> {
  const hit = store.get(key);
  if (hit && now() - hit.fetchedAt < ttlMs) {
    return Promise.resolve({ data: hit.data as T, fetchedAt: hit.fetchedAt, stale: false });
  }
  const failed = failures.get(key);
  if (failed && now() - failed.at < RETRY_AFTER_MS) {
    try {
      return Promise.resolve(answerAfterFailure<T>(key, failed));
    } catch (err) {
      return Promise.reject(err);
    }
  }
  const running = inFlight.get(key);
  if (running) return running as Promise<Envelope<T>>;

  const startedIn = generation.get(key) ?? 0;
  const stillCurrent = () => (generation.get(key) ?? 0) === startedIn;
  const self: { p?: Promise<Envelope<T>> } = {};
  self.p = (async (): Promise<Envelope<T>> => {
    try {
      const data = await load();
      const fetchedAt = now();
      // If the key was invalidated while we were loading, this answer is already out of date: do not keep it.
      if (stillCurrent()) {
        store.set(key, { data, fetchedAt });
        failures.delete(key);
      }
      return { data, fetchedAt, stale: false };
    } catch (err) {
      const failure: Failure = { err, kind: err instanceof FtError ? err.kind : "upstream", at: now() };
      if (stillCurrent()) failures.set(key, failure);
      return answerAfterFailure<T>(key, failure);
    } finally {
      if (inFlight.get(key) === self.p) inFlight.delete(key);
    }
  })();
  inFlight.set(key, self.p);
  return self.p;
}

export function invalidate(key: string): void {
  store.delete(key);
  failures.delete(key);
  inFlight.delete(key);
  generation.set(key, (generation.get(key) ?? 0) + 1);
}

export function clearAll(): void {
  store.clear();
  failures.clear();
  inFlight.clear();
  generation.clear();
}
