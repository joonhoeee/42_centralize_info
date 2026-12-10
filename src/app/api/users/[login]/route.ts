import { errorResponse, guarded } from "@/lib/api";
import { cached } from "@/lib/ft/cache";
import { ft } from "@/lib/ft";
import { loadSkillNames, TEN_MINUTES } from "@/lib/ft/sources";
import { mainCursusId, toProfile } from "@/lib/ft/trim";
import { cleanLogin } from "@/lib/profile";

export const dynamic = "force-dynamic";

/** Any 42 student's profile, by login. */
export async function GET(_req: Request, ctx: { params: Promise<{ login: string }> }) {
  const raw = (await ctx.params).login;
  return guarded(
    async () => {
      const login = cleanLogin(raw);
      if (!login) return errorResponse("notfound", raw);
      return cached(`user:v2:${login}`, TEN_MINUTES, async () => {
        const user = await ft.get<unknown>(`/users/${login}`);
        return toProfile(user, await loadSkillNames(mainCursusId(user)));
      });
    },
    { notFoundDetail: raw.trim() },
  );
}
