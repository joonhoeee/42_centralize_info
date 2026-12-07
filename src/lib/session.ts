import { getToken } from "next-auth/jwt";
import { auth } from "@/auth";
import type { UserToken } from "./auth-rules";

/** Who is signed in, or null. Null also when their 42 token could not be refreshed. */
export async function requireSession(): Promise<{ userId: number; login: string } | null> {
  const session = await auth();
  if (!session?.userId || !session.login || session.error) return null;
  return { userId: session.userId, login: session.login };
}

/** The signed-in person's own 42 token, for acting on their behalf. Server-side only. */
export async function getUserAccessToken(req: Request): Promise<string | null> {
  const jwt = await getToken({
    req,
    secret: process.env.AUTH_SECRET,
    secureCookie: new URL(req.url).protocol === "https:",
  });
  const mine = jwt?.ft as UserToken | undefined;
  if (!mine || mine.error) return null;
  if (Date.now() >= mine.expiresAt * 1000) return null;
  return mine.accessToken;
}
