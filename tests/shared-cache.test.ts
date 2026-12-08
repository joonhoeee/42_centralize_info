import { guarded, sharedCache } from "@/lib/ft/shared-cache";

function fakeStore() {
  const map = new Map<string, unknown>();
  return {
    map,
    get: vi.fn(async (k: string) => map.get(k) ?? null),
    set: vi.fn(async (k: string, v: unknown, options: { ttl: number }) => void map.set(k, options.ttl > 0 ? v : undefined)),
    delete: vi.fn(async (k: string) => void map.delete(k)),
  };
}
const broken = {
  get: async () => Promise.reject(new Error("cache down")),
  set: async () => Promise.reject(new Error("cache down")),
  delete: async () => Promise.reject(new Error("cache down")),
};

test("keys are prefixed for this site and values round-trip", async () => {
  const store = fakeStore();
  const shared = guarded(store);
  await shared.set("me:alice", { data: { a: 1 }, fetchedAt: 5 }, 600);
  expect([...store.map.keys()]).toEqual(["42kl:me:alice"]);
  expect(store.set).toHaveBeenCalledWith("42kl:me:alice", { data: { a: 1 }, fetchedAt: 5 }, { ttl: 600 });
  expect(await shared.get("me:alice")).toEqual({ status: "hit", entry: { data: { a: 1 }, fetchedAt: 5 } });
  await shared.delete("me:alice");
  expect(await shared.get("me:alice")).toEqual({ status: "miss" });
});

test("a value of the wrong shape (say, from an older version) is a miss", async () => {
  const store = fakeStore();
  const shared = guarded(store);
  for (const bad of ["x", 7, { data: 1 }, { fetchedAt: "yesterday", data: 1 }, []]) {
    store.map.set("42kl:k", bad);
    expect(await shared.get("k")).toEqual({ status: "miss" });
  }
});

test("a store that fails never throws out: reads say it is down, writes and deletes just finish", async () => {
  const shared = guarded(broken);
  expect(await shared.get("k")).toEqual({ status: "down" });
  await expect(shared.set("k", { data: 1, fetchedAt: 1 }, 60)).resolves.toBeUndefined();
  await expect(shared.delete("k")).resolves.toBeUndefined();
});

test("off Vercel there is no shared cache", () => {
  vi.stubEnv("VERCEL", "");
  expect(sharedCache()).toBeNull();
  vi.unstubAllEnvs();
});
