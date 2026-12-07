import { encode, getToken } from "next-auth/jwt";
import { auth } from "@/auth";
import { resolveUserToken, type UserToken } from "./auth-rules";
import { refreshWith42 } from "./refresh";

const THIRTY_DAYS_S = 30 * 24 * 60 * 60;

/** Who is signed in, or null. */
export async function requireSession(): Promise<{ userId: number; login: string } | null> {
  const session = await auth();
  if (!session?.userId || !session.login) return null;
  return { userId: session.userId, login: session.login };
}

/**
 * The signed-in person's own 42 token, for acting on their behalf. Server-side only.
 * If the stored token had expired it is refreshed here, and `setCookie` holds the
 * updated session cookie that the caller must send back so the new tokens are kept.
 * Null means they have to sign in again.
 */
export async function getUserAccessToken(req: Request): Promise<{ accessToken: string; setCookie?: string } | null> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  const secure = new URL(req.url).protocol === "https:";
  const cookieName = secure ? "__Secure-authjs.session-token" : "authjs.session-token";
  const jwt = await getToken({ req, secret, secureCookie: secure, salt: cookieName });
  const resolved = await resolveUserToken(jwt?.ft as UserToken | undefined, Date.now(), refreshWith42);
  if (!resolved) return null;
  if (!resolved.refreshed) return { accessToken: resolved.accessToken };

  const value = await encode({ token: { ...jwt, ft: resolved.refreshed }, secret, salt: cookieName, maxAge: THIRTY_DAYS_S });
  const setCookie = `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${THIRTY_DAYS_S}${secure ? "; Secure" : ""}`;
  return { accessToken: resolved.accessToken, setCookie };
}
