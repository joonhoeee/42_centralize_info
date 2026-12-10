import { createFtClient, FtError } from "@/lib/ft/client";

type Call = { url: string; method: string; headers: Record<string, string>; body: string; hasSignal: boolean };

/** A fake 42: answers from a queue and records what it was asked. */
function fake(queue: (Response | Error)[], hourlyBudget?: number) {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const clock = { t: 1_000_000 };
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: init?.body ? String(init.body) : "",
      hasSignal: init?.signal instanceof AbortSignal,
    });
    const next = queue.shift();
    if (!next) throw new Error("fake 42: nothing queued for " + url);
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
  const client = createFtClient({
    uid: "uid",
    secret: "sec",
    hourlyBudget,
    fetchImpl,
    now: () => clock.t,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock.t += ms;
    },
  });
  return { client, calls, sleeps, clock, queue };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const token = (t = "t1") => json({ access_token: t, expires_in: 7200 });
const tokenCalls = (calls: Call[]) => calls.filter((c) => c.url.endsWith("/oauth/token"));

test("fetches the token once and reuses it", async () => {
  const f = fake([token(), json({ a: 1 }), json({ a: 2 }), json({ a: 3 })]);
  await f.client.get("/x");
  await f.client.get("/x");
  await f.client.get("/x");
  expect(tokenCalls(f.calls)).toHaveLength(1);
  expect(tokenCalls(f.calls)[0].method).toBe("POST");
  expect(tokenCalls(f.calls)[0].body).toContain("grant_type=client_credentials");
});

test("sends our User-Agent and bearer token", async () => {
  const f = fake([token(), json({})]);
  await f.client.get("/campus/34", { "filter[active]": "true" });
  const call = f.calls[1];
  expect(call.url).toBe("https://api.intra.42.fr/v2/campus/34?filter%5Bactive%5D=true");
  expect(call.headers["user-agent"]).toBe("42kl-dashboard/1.0");
  expect(call.headers["authorization"]).toBe("Bearer t1");
  expect(f.calls[0].headers["user-agent"]).toBe("42kl-dashboard/1.0");
});

test("renews 5 minutes before expiry", async () => {
  const f = fake([token("t1"), json({}), token("t2"), json({})]);
  await f.client.get("/x");
  f.clock.t += 6_901_000;
  await f.client.get("/x");
  expect(tokenCalls(f.calls)).toHaveLength(2);
  expect(f.calls[3].headers["authorization"]).toBe("Bearer t2");
});

test("on a 401 renews once and retries once", async () => {
  const ok = fake([token("t1"), json({}, 401), token("t2"), json({ ok: true })]);
  expect(await ok.client.get("/x")).toEqual({ ok: true });
  const bad = fake([token("t1"), json({}, 401), token("t2"), json({}, 401)]);
  await expect(bad.client.get("/x")).rejects.toMatchObject({ kind: "upstream" });
});

test("token call 401 becomes kind secret", async () => {
  const f = fake([json({ error: "invalid_client" }, 401)]);
  const err = (await f.client.get("/x").catch((e: unknown) => e)) as FtError;
  expect(err).toBeInstanceOf(FtError);
  expect(err.kind).toBe("secret");
});

test("404 → notfound, 429 → ratelimit, 500 → upstream, thrown fetch → network", async () => {
  const f = fake([token(), json({}, 404), json({}, 429), json({}, 429), json({}, 429), json({}, 500), new TypeError("fetch failed")]);
  await expect(f.client.get("/a")).rejects.toMatchObject({ kind: "notfound", status: 404 });
  await expect(f.client.get("/b")).rejects.toMatchObject({ kind: "ratelimit" });
  await expect(f.client.get("/c")).rejects.toMatchObject({ kind: "upstream" });
  await expect(f.client.get("/d")).rejects.toMatchObject({ kind: "network" });
});

const rows = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: from + i }));

test("getAll follows pages until x-total is reached", async () => {
  const f = fake([token(), json(rows(100), 200, { "x-total": "150" }), json(rows(50, 100), 200, { "x-total": "150" })]);
  const all = await f.client.getAll<{ id: number }>("/campus/34/locations", { "filter[active]": "true" });
  expect(all).toHaveLength(150);
  expect(all[149].id).toBe(149);
  expect(f.calls[1].url).toContain("page%5Bsize%5D=100");
  expect(f.calls[1].url).toContain("page%5Bnumber%5D=1");
  expect(f.calls[2].url).toContain("page%5Bnumber%5D=2");
  expect(f.calls).toHaveLength(3);
});

test("getAll stops on a short page when x-total is missing", async () => {
  const f = fake([token(), json(rows(100)), json(rows(7, 100))]);
  expect(await f.client.getAll("/x")).toHaveLength(107);
  expect(f.calls).toHaveLength(3);
});

test("spaces request starts by at least 550 ms", async () => {
  const f = fake([token(), json({}), json({})]);
  await Promise.all([f.client.get("/a"), f.client.get("/b")]);
  const waits = f.sleeps.filter((ms) => ms > 0);
  expect(waits.length).toBeGreaterThan(0);
  for (const ms of waits) expect(ms).toBeLessThanOrEqual(550);
  expect(waits.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(550);
});

test("asUser.post sends form fields with the user's token, not the app token", async () => {
  const f = fake([json({ id: 9 }, 201)]);
  const out = await f.client.asUser("user-tok").post<{ id: number }>("/events_users", { "events_user[event_id]": "5" });
  expect(out).toEqual({ id: 9 });
  expect(f.calls).toHaveLength(1);
  expect(f.calls[0].method).toBe("POST");
  expect(f.calls[0].headers["authorization"]).toBe("Bearer user-tok");
  expect(f.calls[0].body).toBe("events_user%5Bevent_id%5D=5");
});

test("asUser.delete resolves on 204", async () => {
  const f = fake([new Response(null, { status: 204 })]);
  await expect(f.client.asUser("user-tok").delete("/events_users/1")).resolves.toBeUndefined();
  expect(f.calls[0].method).toBe("DELETE");
});

test("asUser 422 becomes kind refused carrying 42's message", async () => {
  const f = fake([json({ message: "Event is full" }, 422)]);
  const err = (await f.client.asUser("user-tok").post("/events_users", {}).catch((e: unknown) => e)) as FtError;
  expect(err.kind).toBe("refused");
  expect(err.message).toBe("Event is full");
});

test("every request carries a timeout signal so a hung 42 cannot stall the queue", async () => {
  const f = fake([token(), json({})]);
  await f.client.get("/x");
  expect(f.calls.every((c) => c.hasSignal)).toBe(true);
});

test("stops calling 42 once the hourly budget is used, and resumes an hour later", async () => {
  const f = fake([token(), json({}), json({}), json({})], 3);
  await f.client.get("/a");
  await f.client.get("/b");
  await expect(f.client.get("/c")).rejects.toMatchObject({ kind: "ratelimit" });
  expect(f.calls).toHaveLength(3);
  f.clock.t += 3_600_000;
  await f.client.get("/c");
  expect(f.calls).toHaveLength(4);
});

// Several copies of the site (on Vercel, plus anyone's laptop) share 42's two-a-second limit
// but each paces only itself, so now and then 42 says "too fast" to one of them.
test("a 'too fast' answer from 42 is waited out and asked again, for as long as 42 says", async () => {
  const f = fake([token(), json({}, 429, { "retry-after": "2" }), json({ ok: 1 })]);
  expect(await f.client.get("/x")).toEqual({ ok: 1 });
  expect(f.sleeps).toContain(2000);
  expect(f.calls.filter((c) => c.url.includes("/v2/x"))).toHaveLength(2);
});

test("with no Retry-After header the wait is one second", async () => {
  const f = fake([token(), json({}, 429), json({ ok: 1 })]);
  await f.client.get("/x");
  expect(f.sleeps).toContain(1000);
});

test("after three 'too fast' answers in a row it gives up as ratelimit", async () => {
  const f = fake([token(), json({}, 429), json({}, 429), json({}, 429)]);
  await expect(f.client.get("/x")).rejects.toMatchObject({ kind: "ratelimit" });
  expect(f.calls.filter((c) => c.url.includes("/v2/x"))).toHaveLength(3);
});

test("a long wait (42's hourly limit) is not sat through: it fails at once", async () => {
  const f = fake([token(), json({}, 429, { "retry-after": "1800" })]);
  await expect(f.client.get("/x")).rejects.toMatchObject({ kind: "ratelimit" });
  expect(f.calls.filter((c) => c.url.includes("/v2/x"))).toHaveLength(1);
});

test("requests behind a waiting one stay behind it, and every try counts against the hourly budget", async () => {
  const f = fake([token(), json({}, 429), json({ first: 1 }), json({ second: 1 })], 3);
  const [a, b] = await Promise.allSettled([f.client.get("/a"), f.client.get("/b")]);
  expect(a).toMatchObject({ status: "fulfilled", value: { first: 1 } });
  expect(b).toMatchObject({ status: "rejected", reason: { kind: "ratelimit" } }); // token + 2 tries = budget of 3
  expect(f.calls.map((c) => c.url.split("/").pop())).toEqual(["token", "a", "a"]);
});

test("photo fetches a 42 profile picture with the app token, outside the API queue", async () => {
  const jpg = () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
  const { client, calls, sleeps } = fake([token(), jpg(), jpg()]);
  const res = await client.photo("https://cdn.intra.42.fr/users/abc/small_alice.jpg");
  expect(res.status).toBe(200);
  expect(calls[1]).toMatchObject({ url: "https://cdn.intra.42.fr/users/abc/small_alice.jpg", headers: { authorization: "Bearer t1" }, hasSignal: true });
  await client.photo("https://cdn.intra.42.fr/users/abc/small_bob.jpg");
  expect(sleeps).toEqual([]);
});
