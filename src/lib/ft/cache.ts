import { FtError } from "./client";
import { sharedCache, type SharedCache } from "./shared-cache";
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

/** How long the shared cache keeps an entry: well past its ttl, so a copy that never fetched it can still show it as stale when 42 is down. */
function keepSeconds(ttlMs: number): number {
  return Math.round(Math.min(Math.max(ttlMs * 6, 3_600_000), 172_800_000) / 1000);
}

/**
 * Remember the result of `load` for `ttlMs`.
 * If a later load fails, hand back the last good data marked `stale` (with the reason)
 * so the page can keep showing something instead of going blank.
 *
 * With a `shared` cache (on Vercel, where several copies of the site run), that cache is asked first:
 * another copy may have fetched the data already, or may have invalidated what this copy remembers.
 * This copy's own memory then only serves as the stale fallback, and as the cache when `shared` is down.
 */
export function cached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  now: () => number = Date.now,
  shared: SharedCache | null = sharedCache(),
): Promise<Envelope<T>> {
  const hit = store.get(key);
  if (!shared && hit && now() - hit.fetchedAt < ttlMs) {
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
      if (shared) {
        const answer = await shared.get(key);
        const mine = store.get(key);
        if (answer.status === "hit") {
          if (stillCurrent() && (!mine || answer.entry.fetchedAt > mine.fetchedAt)) store.set(key, answer.entry);
          if (now() - answer.entry.fetchedAt < ttlMs) return { data: answer.entry.data as T, fetchedAt: answer.entry.fetchedAt, stale: false };
        } else if (answer.status === "down" && mine && now() - mine.fetchedAt < ttlMs) {
          return { data: mine.data as T, fetchedAt: mine.fetchedAt, stale: false };
        }
      }
      const data = await load();
      const fetchedAt = now();
      // If the key was invalidated while we were loading, this answer is already out of date: do not keep it.
      if (stillCurrent()) {
        store.set(key, { data, fetchedAt });
        failures.delete(key);
        await shared?.set(key, { data, fetchedAt }, keepSeconds(ttlMs));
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

export function invalidate(key: string, shared: SharedCache | null = sharedCache()): void {
  // Not waited for: it never throws, and the caller's own next read asks the shared cache again anyway.
  void shared?.delete(key);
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
