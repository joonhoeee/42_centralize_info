import { cached, invalidate, clearAll } from "@/lib/ft/cache";
import { FtError } from "@/lib/ft/client";

let t = 0;
const now = () => t;
beforeEach(() => {
  clearAll();
  t = 1000;
});

test("returns fresh data without reloading inside the ttl", async () => {
  const load = vi.fn(async () => "a");
  await cached("k", 100, load, now);
  t += 99;
  const env = await cached("k", 100, load, now);
  expect(load).toHaveBeenCalledTimes(1);
  expect(env).toEqual({ data: "a", fetchedAt: 1000, stale: false });
});

test("reloads after the ttl", async () => {
  const load = vi.fn().mockResolvedValueOnce("a").mockResolvedValueOnce("b");
  await cached("k", 100, load, now);
  t += 100;
  expect((await cached("k", 100, load, now)).data).toBe("b");
});

test("on load failure serves the last good data as stale", async () => {
  const load = vi.fn().mockResolvedValueOnce("a").mockRejectedValueOnce(new Error("down"));
  await cached("k", 100, load, now);
  t += 500;
  expect(await cached("k", 100, load, now)).toEqual({ data: "a", fetchedAt: 1000, stale: true, staleReason: "upstream" });
});

test("on load failure with nothing cached, rethrows", async () => {
  await expect(cached("k", 100, async () => Promise.reject(new Error("down")), now)).rejects.toThrow("down");
});

test("concurrent calls share one load", async () => {
  const load = vi.fn(async () => "a");
  const [x, y] = await Promise.all([cached("k", 100, load, now), cached("k", 100, load, now)]);
  expect(load).toHaveBeenCalledTimes(1);
  expect(x.data).toBe("a");
  expect(y.data).toBe("a");
});

test("invalidate forces a reload", async () => {
  const load = vi.fn().mockResolvedValueOnce("a").mockResolvedValueOnce("b");
  await cached("k", 100, load, now);
  invalidate("k");
  expect((await cached("k", 100, load, now)).data).toBe("b");
});

test("a stale answer says why: an expired secret is not hidden behind old data", async () => {
  const load = vi.fn().mockResolvedValueOnce("a").mockRejectedValueOnce(new FtError("secret", 401));
  await cached("k", 100, load, now);
  t += 500;
  expect((await cached("k", 100, load, now)).staleReason).toBe("secret");
});

test("a failure with nothing cached is remembered for 30 s so 42 is not hammered", async () => {
  const load = vi.fn().mockRejectedValue(new FtError("notfound", 404));
  await expect(cached("k", 100, load, now)).rejects.toMatchObject({ kind: "notfound" });
  t += 29_000;
  await expect(cached("k", 100, load, now)).rejects.toMatchObject({ kind: "notfound" });
  expect(load).toHaveBeenCalledTimes(1);
  t += 1_000;
  await expect(cached("k", 100, load, now)).rejects.toMatchObject({ kind: "notfound" });
  expect(load).toHaveBeenCalledTimes(2);
});

test("a stale answer is also held for 30 s before 42 is asked again", async () => {
  const load = vi.fn().mockResolvedValueOnce("a").mockRejectedValue(new FtError("network", 0));
  await cached("k", 100, load, now);
  t += 500;
  await cached("k", 100, load, now);
  t += 10_000;
  expect((await cached("k", 100, load, now)).stale).toBe(true);
  expect(load).toHaveBeenCalledTimes(2);
});

test("invalidate during a running load: the old answer is not kept", async () => {
  let finish!: (v: string) => void;
  const slow = new Promise<string>((r) => (finish = r));
  const first = cached("k", 100, () => slow, now);
  invalidate("k");
  finish("before");
  await first;
  const load = vi.fn(async () => "after");
  expect((await cached("k", 100, load, now)).data).toBe("after");
});

// --- with a cache shared between hosted copies -----------------------------
import type { SharedCache, SharedEntry } from "@/lib/ft/shared-cache";

function fakeShared(initial?: SharedEntry, down = false) {
  let entry: SharedEntry | null = initial ?? null;
  const shared: SharedCache = {
    get: vi.fn(async () => (down ? { status: "down" as const } : entry ? { status: "hit" as const, entry } : { status: "miss" as const })),
    set: vi.fn(async (_k: string, e: SharedEntry) => void (entry = e)),
    delete: vi.fn(async () => void (entry = null)),
  };
  return shared;
}

test("another copy already fetched it: no load, and its fetch time is reported", async () => {
  const load = vi.fn(async () => "mine");
  const shared = fakeShared({ data: "theirs", fetchedAt: 950 });
  expect(await cached("k", 100, load, now, shared)).toEqual({ data: "theirs", fetchedAt: 950, stale: false });
  expect(load).not.toHaveBeenCalled();
});

test("the shared entry is older than the ttl: loads, and shares the new value", async () => {
  const load = vi.fn(async () => "new");
  const shared = fakeShared({ data: "old", fetchedAt: 800 });
  expect(await cached("k", 100, load, now, shared)).toEqual({ data: "new", fetchedAt: 1000, stale: false });
  expect(shared.set).toHaveBeenCalledWith("k", { data: "new", fetchedAt: 1000 }, 3600);
});

test("shared entries are kept six times the ttl, at least an hour and at most two days", async () => {
  const forDay = fakeShared();
  const forTwentyMin = fakeShared();
  await cached("day", 86_400_000, async () => 1, now, forDay);
  await cached("twenty-min", 1_200_000, async () => 1, now, forTwentyMin);
  expect(forDay.set).toHaveBeenCalledWith("day", expect.anything(), 172_800);
  expect(forTwentyMin.set).toHaveBeenCalledWith("twenty-min", expect.anything(), 7200);
});

test("memory is not trusted over the shared cache: an entry another copy invalidated is loaded again", async () => {
  const load = vi.fn().mockResolvedValueOnce("a").mockResolvedValueOnce("b");
  const shared = fakeShared();
  await cached("k", 100, load, now, shared);
  await shared.delete("k"); // what another copy's invalidate does
  t += 10;
  expect((await cached("k", 100, load, now, shared)).data).toBe("b");
});

test("42 is down and this copy never fetched: the shared entry is served as stale, with the reason", async () => {
  const shared = fakeShared({ data: "old", fetchedAt: 100 });
  const load = vi.fn(async () => Promise.reject(new FtError("network", 0)));
  expect(await cached("k", 100, load, now, shared)).toEqual({ data: "old", fetchedAt: 100, stale: true, staleReason: "network" });
});

test("42 is down and nothing is shared: the error comes out, as without a shared cache", async () => {
  await expect(cached("k", 100, async () => Promise.reject(new Error("down")), now, fakeShared())).rejects.toThrow("down");
});

test("the shared cache is down: this copy's memory is used, and 42 is asked only when that is old", async () => {
  const load = vi.fn().mockResolvedValueOnce("a").mockResolvedValueOnce("b");
  const shared = fakeShared(undefined, true);
  await cached("k", 100, load, now, shared);
  t += 50;
  expect((await cached("k", 100, load, now, shared)).data).toBe("a");
  t += 60;
  expect((await cached("k", 100, load, now, shared)).data).toBe("b");
  expect(load).toHaveBeenCalledTimes(2);
});

test("concurrent calls share one shared lookup and one load", async () => {
  const load = vi.fn(async () => "a");
  const shared = fakeShared();
  await Promise.all([cached("k", 100, load, now, shared), cached("k", 100, load, now, shared)]);
  expect(shared.get).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(1);
});

test("invalidate also removes the shared entry", async () => {
  const shared = fakeShared({ data: "old", fetchedAt: 990 });
  invalidate("k", shared);
  expect(shared.delete).toHaveBeenCalledWith("k");
});
