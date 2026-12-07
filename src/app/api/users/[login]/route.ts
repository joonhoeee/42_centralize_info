import { errorResponse, guarded } from "@/lib/api";
import { cached } from "@/lib/ft/cache";
import { ft } from "@/lib/ft";
import { TEN_MINUTES } from "@/lib/ft/sources";
import { toProfile } from "@/lib/ft/trim";
import { cleanLogin } from "@/lib/profile";

export const dynamic = "force-dynamic";

/** Any 42 student's profile, by login. */
export async function GET(_req: Request, ctx: { params: Promise<{ login: string }> }) {
  const raw = (await ctx.params).login;
  return guarded(
    async () => {
      const login = cleanLogin(raw);
      if (!login) return errorResponse("notfound", raw);
      return cached(`user:${login}`, TEN_MINUTES, async () => toProfile(await ft.get<unknown>(`/users/${login}`)));
    },
    { notFoundDetail: raw.trim() },
  );
}
