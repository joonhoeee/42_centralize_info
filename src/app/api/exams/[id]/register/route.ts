// Register the signed-in person for an exam on intra.
// There is no unregister here: 42 needs the registration's id to remove it and gives
// apps no way to look that id up afterwards, so undoing an exam registration is done on intra.
import { actAsUser } from "@/lib/act-as-user";
import { ft } from "@/lib/ft";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return actAsUser(req, (await ctx.params).id, "exam", async ({ userId, token, id }) => {
    // The user id always comes from the session, never from the request.
    await ft.asUser(token).post(`/exams/${id}/exams_users`, { "exams_user[user_id]": String(userId) });
    return Response.json({ registered: true }, { status: 201 });
  });
}
