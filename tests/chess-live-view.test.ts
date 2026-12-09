import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { clockText, keepNewest } from "@/components/chess/LiveGame";
import type { GameView } from "@/lib/chess/view";
import { CreateForm } from "@/components/chess/Lobbies";

test("clocks: minutes and seconds, tenths under 10 s, never negative", () => {
  expect(clockText(65_000)).toBe("1:05");
  expect(clockText(600_000)).toBe("10:00");
  expect(clockText(10_000)).toBe("0:10");
  expect(clockText(9_450)).toBe("0:09.4");
  expect(clockText(0)).toBe("0:00.0");
  expect(clockText(-300)).toBe("0:00.0");
});

test("the create form starts on the defaults: Random, 5+3, Public, Rated, takebacks off", () => {
  const out = renderToStaticMarkup(createElement(CreateForm, { onCreated: () => {} }));
  const pressed = [...out.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([^<]+)</g)].map((m) => m[1]);
  expect(pressed).toEqual(["Random", "5+3", "Public", "Rated", "Off"]);
  for (const t of ["1+0", "3+2", "10+0", "15+10", "No clock", "White", "Black", "Private", "Casual", "On"]) expect(out).toContain(`>${t}</button>`);
  expect(out).toContain(">Create lobby</button>");
});

test("an answer older than the one shown is dropped", () => {
  const v = (version: number) => ({ version }) as GameView;
  expect(keepNewest(null, v(3))).toEqual(v(3));
  expect(keepNewest(v(5), v(4))).toEqual(v(5));
  expect(keepNewest(v(5), v(5))).toEqual(v(5));
  expect(keepNewest(v(5), v(6))).toEqual(v(6));
});
