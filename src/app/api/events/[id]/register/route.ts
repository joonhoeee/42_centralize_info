// Register / unregister the signed-in person for an event on intra.
// These are the only calls made with the person's own 42 token.
import { errorResponse, guarded } from "@/lib/api";
import { invalidate } from "@/lib/ft/cache";
import { ft } from "@/lib/ft";
import { getUserAccessToken } from "@/lib/session";
import type { ApiError } from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function notFound(message: string): Response {
  const body: ApiError = { error: { kind: "notfound", message } };
  return Response.json(body, { status: 404 });
}

async function act(
  req: Request,
  ctx: Ctx,
  run: (who: { userId: number; login: string; token: string; eventId: string }) => Promise<Response>,
): Promise<Response> {
  const eventId = (await ctx.params).id;
  return guarded(async ({ userId, login }) => {
    if (!/^\d+$/.test(eventId)) return notFound("No such event.");
    const token = await getUserAccessToken(req);
    if (!token) return errorResponse("session");
    const res = await run({ userId, login, token, eventId });
    if (res.ok) invalidate(`me:${login}`); // so the "Registered" mark updates at once
    return res;
  });
}

export function POST(req: Request, ctx: Ctx) {
  return act(req, ctx, async ({ userId, token, eventId }) => {
    // The user id always comes from the session, never from the request.
    await ft.asUser(token).post("/events_users", {
      "events_user[event_id]": eventId,
      "events_user[user_id]": String(userId),
    });
    return Response.json({ registered: true }, { status: 201 });
  });
}

export function DELETE(req: Request, ctx: Ctx) {
  return act(req, ctx, async ({ userId, token, eventId }) => {
    const mine = await ft.get<{ id: number }[]>(`/users/${userId}/events_users`, { "filter[event_id]": eventId });
    if (!mine.length) return notFound("You are not registered for this event.");
    await ft.asUser(token).delete(`/events_users/${mine[0].id}`);
    return Response.json({ registered: false });
  });
}
