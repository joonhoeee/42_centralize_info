// Shared wrapper for our own /api routes: check the session, run the handler,
// and turn any 42 problem into a small JSON error with plain words.
import { FtError } from "./ft/client";
import { messageFor } from "./messages";
import { requireSession } from "./session";
import type { ApiError, ErrorKind } from "./types";

const STATUS: Record<ErrorKind, number> = {
  session: 401,
  notfound: 404,
  refused: 409,
  secret: 500,
  upstream: 502,
  network: 502,
  ratelimit: 503,
};

export function errorResponse(kind: ErrorKind, detail?: string): Response {
  const body: ApiError = { error: { kind, message: messageFor(kind, detail) } };
  return Response.json(body, { status: STATUS[kind] });
}

export async function guarded<T>(
  handler: (session: { userId: number; login: string }) => Promise<T | Response>,
  opts: { status?: number; notFoundDetail?: string } = {},
): Promise<Response> {
  const session = await requireSession();
  if (!session) return errorResponse("session");
  try {
    const result = await handler(session);
    return result instanceof Response ? result : Response.json(result, { status: opts.status ?? 200 });
  } catch (err) {
    if (err instanceof FtError) {
      const detail = err.kind === "notfound" ? opts.notFoundDetail : err.kind === "refused" ? err.message : undefined;
      return errorResponse(err.kind, detail);
    }
    console.error("unexpected error in route", err instanceof Error ? err.message : err);
    return errorResponse("upstream");
  }
}
