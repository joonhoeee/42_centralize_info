// Register / unregister the signed-in person for an event on intra.
import { actAsUser, notFound } from "@/lib/act-as-user";
import { ft } from "@/lib/ft";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  return actAsUser(req, (await ctx.params).id, "event", async ({ userId, token, id }) => {
    // The user id always comes from the session, never from the request.
    await ft.asUser(token).post("/events_users", {
      "events_user[event_id]": id,
      "events_user[user_id]": String(userId),
    });
    return Response.json({ registered: true }, { status: 201 });
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return actAsUser(req, (await ctx.params).id, "event", async ({ userId, token, id }) => {
    const mine = await ft.get<{ id: number }[]>(`/users/${userId}/events_users`, { "filter[event_id]": id });
    if (!mine.length) return notFound("You are not registered for this event.");
    await ft.asUser(token).delete(`/events_users/${mine[0].id}`);
    return Response.json({ registered: false });
  });
}
