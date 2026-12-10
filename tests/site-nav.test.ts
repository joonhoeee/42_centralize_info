import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ usePathname: () => "/projects" }));

import { SiteNav } from "@/components/SiteNav";

test("nav lists Dashboard, Projects, Cluster map, Leaderboard, with Projects linking to /projects", () => {
  const out = renderToStaticMarkup(createElement(SiteNav));
  expect([...out.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1])).toEqual(["Dashboard", "Projects", "Cluster map", "Leaderboard"]);
  expect(out).toContain('<a aria-current="page" href="/projects">Projects</a>');
});
