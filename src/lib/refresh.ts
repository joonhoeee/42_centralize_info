// Swapping a person's expired 42 token for a new one. Server-side only.
import type { Refreshed } from "./auth-rules";

// 42 accepts a refresh token once. If two requests arrive together with the same
// expired token, they share one refresh instead of the second one failing.
const holder = globalThis as unknown as { __ftRefreshes?: Map<string, Promise<Refreshed>> };
const recent = (holder.__ftRefreshes ??= new Map());

export function refreshWith42(refreshToken: string): Promise<Refreshed> {
  let running = recent.get(refreshToken);
  if (!running) {
    running = (async () => {
      const res = await fetch("https://api.intra.42.fr/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "42kl-dashboard/1.0" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
          client_id: process.env.FT_UID ?? "",
          client_secret: process.env.FT_SECRET ?? "",
        }).toString(),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error("refresh refused: " + res.status);
      return (await res.json()) as Refreshed;
    })();
    recent.set(refreshToken, running);
    setTimeout(() => recent.delete(refreshToken), 60_000);
  }
  return running;
}
