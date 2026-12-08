// A cache shared by every running copy of the site. On Vercel that is the Runtime Cache;
// on a laptop there is only one copy, so there is none and cache.ts uses its own memory alone.
import { getCache } from "@vercel/functions";

export type SharedEntry = { data: unknown; fetchedAt: number };
export type SharedAnswer = { status: "hit"; entry: SharedEntry } | { status: "miss" } | { status: "down" };
export type SharedCache = {
  /** Never throws. "down" means the cache could not be asked, which is not the same as "not there". */
  get(key: string): Promise<SharedAnswer>;
  /** Never throws. */
  set(key: string, entry: SharedEntry, keepSeconds: number): Promise<void>;
  /** Never throws. */
  delete(key: string): Promise<void>;
};

type Store = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, options: { ttl: number }): Promise<void>;
  delete(key: string): Promise<void>;
};

// On a hobby team the Runtime Cache is shared by all of the team's projects, so our keys carry our name.
const PREFIX = "42kl:";

function isEntry(value: unknown): value is SharedEntry {
  return typeof value === "object" && value !== null && !Array.isArray(value) && "data" in value && typeof (value as SharedEntry).fetchedAt === "number";
}

/** Wraps a store so that a cache problem can never become a page error, and odd values count as absent. */
export function guarded(store: Store): SharedCache {
  const complain = (what: string, err: unknown) => console.warn(`shared cache ${what} failed:`, err instanceof Error ? err.message : err);
  return {
    async get(key) {
      try {
        const value = await store.get(PREFIX + key);
        return isEntry(value) ? { status: "hit", entry: { data: value.data, fetchedAt: value.fetchedAt } } : { status: "miss" };
      } catch (err) {
        complain("read", err);
        return { status: "down" };
      }
    },
    async set(key, entry, keepSeconds) {
      try {
        await store.set(PREFIX + key, entry, { ttl: keepSeconds });
      } catch (err) {
        complain("write", err);
      }
    },
    async delete(key) {
      try {
        await store.delete(PREFIX + key);
      } catch (err) {
        complain("delete", err);
      }
    },
  };
}

let onVercel: SharedCache | null = null;

/** The Runtime Cache when running on Vercel, otherwise null. */
export function sharedCache(): SharedCache | null {
  if (!process.env.VERCEL) return null;
  // Asked for on each use: Vercel hands out the cache per request.
  return (onVercel ??= guarded({
    get: (key) => getCache().get(key),
    set: (key, value, options) => getCache().set(key, value, options),
    delete: (key) => getCache().delete(key),
  }));
}
