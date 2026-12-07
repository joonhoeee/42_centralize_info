import { cached, invalidate, clearAll } from "@/lib/ft/cache";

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
  expect(await cached("k", 100, load, now)).toEqual({ data: "a", fetchedAt: 1000, stale: true });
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
