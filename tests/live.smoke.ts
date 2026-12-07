// Talks to the real 42 API. Not part of `npm test`. Run with:
//   node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.live.config.ts
import { ft } from "@/lib/ft";

test("the real API answers for campus 34", async () => {
  const campus = await ft.get<{ name: string }>("/campus/34");
  expect(campus.name).toBe("Kuala Lumpur");
});

import { toOccupants, toUpcoming, toProfile } from "@/lib/ft/trim";
import { floorOfHost } from "@/lib/layout";

test("real cluster sessions, events and a profile fit our shapes", async () => {
  const occupants = toOccupants(await ft.getAll<unknown>("/campus/34/locations", { "filter[active]": "true" }));
  for (const o of occupants) expect(o.login).toBeTruthy();
  const offMap = occupants.filter((o) => floorOfHost(o.host) === null).map((o) => o.host);
  console.log(`live: ${occupants.length} people in clusters, ${offMap.length} on unknown machines ${offMap.join(",")}`);

  const upcoming = toUpcoming(
    await ft.get<unknown[]>("/campus/34/events", { "filter[future]": "true" }),
    await ft.get<unknown[]>("/campus/34/exams", { "filter[future]": "true" }),
  );
  console.log(`live: ${upcoming.length} upcoming items`);

  await expect(ft.get("/users/zzzz-not-a-login")).rejects.toMatchObject({ kind: "notfound" });
  const login = process.env.SMOKE_LOGIN;
  if (login) {
    const p = toProfile(await ft.get<unknown>(`/users/${login}`));
    console.log(`live: profile has ${p.skills.length} skills, ${p.finished.length} finished projects`);
    expect(p.login).toBe(login);
  }
});
