import { isKlAccount, refreshIfNeeded } from "@/lib/auth-rules";

test("only campus 34 accounts pass", () => {
  expect(isKlAccount({ campus: [{ id: 1 }, { id: 34 }] })).toBe(true);
  expect(isKlAccount({ campus: [{ id: 1 }] })).toBe(false);
  expect(isKlAccount({})).toBe(false);
});

// expiresAt is in seconds; now is in ms. A token counts as expired from 60 s before expiresAt.
const tok = { userId: 1, login: "alice", accessToken: "a1", refreshToken: "r1", expiresAt: 10_000 };

test("a live token is returned untouched and no refresh is made", async () => {
  const spy = vi.fn();
  expect(await refreshIfNeeded(tok, 9_939_999, spy)).toBe(tok);
  expect(spy).not.toHaveBeenCalled();
});

test("an expired token is refreshed and both tokens are replaced", async () => {
  const out = await refreshIfNeeded(tok, 9_940_000, async (r) => {
    expect(r).toBe("r1");
    return { access_token: "a2", refresh_token: "r2", expires_in: 7200 };
  });
  expect(out).toMatchObject({ userId: 1, login: "alice", accessToken: "a2", refreshToken: "r2", expiresAt: 9_940 + 7200 });
  expect(out.error).toBeUndefined();
});

test("a failed refresh marks the token so the user is asked to sign in again", async () => {
  const out = await refreshIfNeeded(tok, 9_940_000, async () => {
    throw new Error("nope");
  });
  expect(out.error).toBe("refresh_failed");
});
