import NextAuth from "next-auth";
import FortyTwo from "next-auth/providers/42-school";
import { isKlAccount, type UserToken } from "@/lib/auth-rules";

declare module "next-auth" {
  interface Session {
    userId?: number;
    login?: string;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", error: "/signin" },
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
    // On sign-in, put who you are and your 42 tokens into the encrypted session cookie.
    // The tokens are only read again by the register / unregister route (src/lib/session.ts).
    jwt({ token, account, profile }) {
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
      return token;
    },
    // What page code is allowed to see: who you are, never the tokens.
    session({ session, token }) {
      const mine = token.ft as UserToken | undefined;
      return { ...session, userId: mine?.userId, login: mine?.login };
    },
  },
});
