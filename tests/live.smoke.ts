// Talks to the real 42 API. Not part of `npm test`. Run with:
//   node --env-file=.env node_modules/vitest/vitest.mjs run --config vitest.live.config.ts
import { ft } from "@/lib/ft";

test("the real API answers for campus 34", async () => {
  const campus = await ft.get<{ name: string }>("/campus/34");
  expect(campus.name).toBe("Kuala Lumpur");
});
