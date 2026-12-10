// A 42 profile picture, fetched with the app's token: 42's image server refuses photos embedded in other sites.
// Only for signed-in students, and only for 42's own profile photo addresses, so this is never an open relay.
import { errorResponse, guarded } from "@/lib/api";
import { ft } from "@/lib/ft";

export const dynamic = "force-dynamic";

const PHOTO_PATH = /^\/users\/[0-9a-f]+\/[\w-]+\.(?:jpe?g|png|gif|webp)$/i;

/** The address when it is a profile photo on 42's image server, else null. */
function photoAddress(src: string | null): string | null {
  if (!src) return null;
  try {
    const url = new URL(src);
    if (url.protocol !== "https:" || url.hostname !== "cdn.intra.42.fr" || url.search || !PHOTO_PATH.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function GET(req: Request) {
  return guarded(async () => {
    const src = photoAddress(new URL(req.url).searchParams.get("src"));
    if (!src) return Response.json({ error: { kind: "refused", message: "Not a 42 profile photo." } }, { status: 400 });
    const res = await ft.photo(src);
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return errorResponse("notfound", "That photo is not available.");
    return new Response(await res.arrayBuffer(), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400" } });
  });
}
