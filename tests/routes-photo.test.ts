const session = vi.hoisted(() => ({ value: { userId: 101, login: "alice" } as { userId: number; login: string } | null }));
const ft = vi.hoisted(() => ({ get: vi.fn(), getAll: vi.fn(), asUser: vi.fn(), photo: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireSession: async () => session.value, getUserAccessToken: async () => null }));
vi.mock("@/lib/ft", () => ({ ft }));

import { GET } from "@/app/api/photo/route";

const CDN = "https://cdn.intra.42.fr/users/2e51d35daa55525de24997ea1eb8fd85/small_alice.jpg";
const get = (src: string | null) => GET(new Request(`http://localhost/api/photo${src === null ? "" : `?src=${encodeURIComponent(src)}`}`));

beforeEach(() => {
  session.value = { userId: 101, login: "alice" };
  ft.photo.mockReset();
  ft.photo.mockResolvedValue(new Response(new Uint8Array([9, 9]), { headers: { "content-type": "image/jpeg" } }));
});

test("signed out → 401 and nothing fetched", async () => {
  session.value = null;
  expect((await get(CDN)).status).toBe(401);
  expect(ft.photo).not.toHaveBeenCalled();
});

test("passes 42's photo through, cached privately for a day", async () => {
  const res = await get(CDN);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/jpeg");
  expect(res.headers.get("cache-control")).toBe("private, max-age=86400");
  expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([9, 9]);
  expect(ft.photo).toHaveBeenCalledWith(CDN);
});

test("only 42 profile photo addresses are fetched", async () => {
  for (const bad of [null, "https://evil.example/users/abc/x.jpg", "http://cdn.intra.42.fr/users/abc/x.jpg", "https://cdn.intra.42.fr/other/x.jpg", "https://cdn.intra.42.fr/users/abc/../../x.jpg", "https://cdn.intra.42.fr.evil.example/users/abc/x.jpg"]) {
    expect((await get(bad)).status).toBe(400);
  }
  expect(ft.photo).not.toHaveBeenCalled();
});

test("42 refusing or sending something that is not an image → 404", async () => {
  ft.photo.mockResolvedValueOnce(new Response("no", { status: 403, headers: { "content-type": "text/html" } }));
  expect((await get(CDN)).status).toBe(404);
  ft.photo.mockResolvedValueOnce(new Response("<html>", { headers: { "content-type": "text/html" } }));
  expect((await get(CDN)).status).toBe(404);
});
