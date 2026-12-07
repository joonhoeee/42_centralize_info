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
