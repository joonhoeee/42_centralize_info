import { resolveUserToken } from "@/lib/auth-rules";

const tok = { userId: 1, login: "alice", accessToken: "a1", refreshToken: "r1", expiresAt: 10_000 };

test("a live personal token is used as it is", async () => {
  const spy = vi.fn();
  expect(await resolveUserToken(tok, 9_000_000, spy)).toEqual({ accessToken: "a1", refreshed: null });
  expect(spy).not.toHaveBeenCalled();
});

test("an expired personal token is refreshed and the new one handed back to be saved", async () => {
  const out = await resolveUserToken(tok, 10_500_000, async () => ({ access_token: "a2", refresh_token: "r2", expires_in: 7200 }));
  expect(out?.accessToken).toBe("a2");
  expect(out?.refreshed).toMatchObject({ userId: 1, login: "alice", accessToken: "a2", refreshToken: "r2", expiresAt: 10_500 + 7200 });
});

test("a failed refresh, or no token at all, gives null", async () => {
  expect(await resolveUserToken(tok, 10_500_000, async () => Promise.reject(new Error("no")))).toBeNull();
  expect(await resolveUserToken(undefined, 0, vi.fn())).toBeNull();
});
