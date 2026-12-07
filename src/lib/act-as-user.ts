// Shared by the routes that act on intra as the signed-in person (register for an event or an exam).
// These are the only calls made with the person's own 42 token.
import { errorResponse, guarded } from "./api";
import { invalidate } from "./ft/cache";
import { FtError } from "./ft/client";
import { getUserAccessToken } from "./session";
import type { ApiError } from "./types";

export function notFound(message: string): Response {
  const body: ApiError = { error: { kind: "notfound", message } };
  return Response.json(body, { status: 404 });
}

/**
 * Check the session and the numeric id, get the person's token, run the action, and on success
 * forget their cached status so the "Registered" mark updates at once.
 * `thing` is the word used in messages: "event" or "exam".
 */
export async function actAsUser(
  req: Request,
  id: string,
  thing: string,
  run: (who: { userId: number; login: string; token: string; id: string }) => Promise<Response>,
): Promise<Response> {
  let setCookie: string | undefined;
  const res = await guarded(async ({ userId, login }) => {
    if (!/^\d+$/.test(id)) return notFound(`No such ${thing}.`);
    const mine = await getUserAccessToken(req);
    if (!mine) return errorResponse("session");
    setCookie = mine.setCookie;
    try {
      const done = await run({ userId, login, token: mine.accessToken, id });
      if (done.ok) invalidate(`me:${login}`);
      return done;
    } catch (err) {
      if (err instanceof FtError && err.kind === "notfound") return notFound(`That ${thing} no longer exists.`);
      throw err;
    }
  });
  // If the person's 42 token was refreshed on the way, save it, whatever the outcome:
  // the old refresh token has been used up.
  if (setCookie) res.headers.append("set-cookie", setCookie);
  return res;
}
