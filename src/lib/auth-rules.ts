// The sign-in rules, kept free of framework code so they can be tested on their own.

export const KL_CAMPUS_ID = 34;

/** What we keep about a signed-in person inside the encrypted session cookie. */
export type UserToken = {
  userId: number;
  login: string;
  accessToken: string;
  refreshToken: string;
  /** When the access token ends, in seconds since 1970. */
  expiresAt: number;
  error?: "refresh_failed";
};

export type Refreshed = { access_token: string; refresh_token: string; expires_in: number };

export function isKlAccount(profile: { campus?: { id: number }[] }): boolean {
  return (profile.campus ?? []).some((c) => c.id === KL_CAMPUS_ID);
}

const EARLY_S = 60; // treat the token as expired a minute early

/** Swap an expired personal token for a new one. `now` is in milliseconds. */
export async function refreshIfNeeded(
  token: UserToken,
  now: number,
  doRefresh: (refreshToken: string) => Promise<Refreshed>,
): Promise<UserToken> {
  if (now < (token.expiresAt - EARLY_S) * 1000) return token;
  try {
    const fresh = await doRefresh(token.refreshToken);
    return {
      userId: token.userId,
      login: token.login,
      accessToken: fresh.access_token,
      refreshToken: fresh.refresh_token,
      expiresAt: Math.floor(now / 1000) + fresh.expires_in,
    };
  } catch {
    return { ...token, error: "refresh_failed" };
  }
}
