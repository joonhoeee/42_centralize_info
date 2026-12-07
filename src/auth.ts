import NextAuth from "next-auth";
import FortyTwo from "next-auth/providers/42-school";
import { isKlAccount, refreshIfNeeded, type Refreshed, type UserToken } from "@/lib/auth-rules";

declare module "next-auth" {
  interface Session {
    userId?: number;
    login?: string;
    error?: "refresh_failed";
  }
}

// Several requests can arrive at once with the same expired token. 42 only accepts
// a refresh token once, so share one refresh between them for a minute.
const recentRefreshes = new Map<string, Promise<Refreshed>>();

function refreshWith42(refreshToken: string): Promise<Refreshed> {
  let running = recentRefreshes.get(refreshToken);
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
      });
      if (!res.ok) throw new Error("refresh refused: " + res.status);
      return (await res.json()) as Refreshed;
    })();
    recentRefreshes.set(refreshToken, running);
    setTimeout(() => recentRefreshes.delete(refreshToken), 60_000);
  }
  return running;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/signin" },
  providers: [
    FortyTwo({
      clientId: process.env.FT_UID,
      clientSecret: process.env.FT_SECRET,
      // "profile" is what lets a person register / unregister for events.
      authorization: { params: { scope: "public profile" } },
    }),
  ],
  callbacks: {
    // Only 42 Kuala Lumpur accounts get in.
    signIn({ profile }) {
      return isKlAccount((profile ?? {}) as { campus?: { id: number }[] }) ? true : "/denied";
    },
    // Runs whenever the session cookie is read. The person's tokens live only in here.
    async jwt({ token, account, profile }) {
      if (account && profile) {
        const mine: UserToken = {
          userId: Number(profile.id),
          login: String(profile.login),
          accessToken: String(account.access_token),
          refreshToken: String(account.refresh_token),
          expiresAt: account.expires_at ?? Math.floor(Date.now() / 1000) + 7200,
        };
        return { ft: mine };
      }
      const current = token.ft as UserToken | undefined;
      if (!current || current.error) return token;
      return { ...token, ft: await refreshIfNeeded(current, Date.now(), refreshWith42) };
    },
    // What page code is allowed to see: who you are, never the tokens.
    session({ session, token }) {
      const mine = token.ft as UserToken | undefined;
      return { ...session, userId: mine?.userId, login: mine?.login, error: mine?.error };
    },
  },
});
