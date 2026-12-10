import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProjectsCard } from "@/components/ProjectsCard";
import type { ProjectGroup } from "@/lib/types";
import { duplicateKeys } from "./fixtures/keys";

// So the card can be called as a plain function and its element tree inspected; rendering is unaffected.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), useState: <T,>(v: T) => [v, () => {}] }));

const group: ProjectGroup = {
  cursusId: 21,
  cursusName: "42cursus",
  inProgress: [{ name: "minishell", slug: "42cursus-minishell" }],
  finished: [
    { name: "push_swap", slug: "push_swap", mark: 84, passed: true, markedAt: null },
    { name: "ft_printf", mark: 0, passed: false, markedAt: null },
    { name: "Libft", mark: 125, passed: true, markedAt: null },
  ],
};

test("a tile per project: in progress first, then each result with a bar filled to its mark", () => {
  const out = renderToStaticMarkup(createElement(ProjectsCard, { groups: [group], login: "alice" }));
  expect(out.match(/class="ptile /g)).toHaveLength(4);
  const tiles = out.slice(out.indexOf('class="ptiles"'));
  expect(tiles.indexOf("minishell")).toBeLessThan(tiles.indexOf("push_swap"));
  expect(out).toContain('class="ptile fail"');
  // 84 of 125, and Libft's 100 plus 25 of bonus.
  expect(out).toContain("width:67.2%");
  expect(out).toContain('class="pbar-bonus" style="left:80%;width:20%"');
});

test("the summary counts passes and fails, averages the passed marks, and trails the results oldest first", () => {
  const out = renderToStaticMarkup(createElement(ProjectsCard, { groups: [group], login: "alice" }));
  expect(out).toContain("<b>2</b> passed");
  expect(out).toContain("<b>1</b> failed");
  expect(out).toContain("average <b>105</b>");
  const trail = out.slice(out.indexOf('class="ptrail"'), out.indexOf("</ol>"));
  expect(trail.indexOf("Libft")).toBeLessThan(trail.indexOf("push_swap"));
});

test("with nothing to show it says so", () => {
  const out = renderToStaticMarkup(createElement(ProjectsCard, { groups: [{ ...group, inProgress: [], finished: [] }], login: "alice" }));
  expect(out).toContain("No projects yet");
  expect(out).not.toContain("ptrail");
});

test("each tile's name opens that person's project page on intra; no slug → plain name; the trail stays unlinked", () => {
  const out = renderToStaticMarkup(createElement(ProjectsCard, { groups: [group], login: "alice" }));
  expect(out).toContain('href="https://projects.intra.42.fr/42cursus-minishell/alice"');
  expect(out).toContain('href="https://projects.intra.42.fr/push_swap/alice"');
  expect(out).toContain('<span class="ptile-name">ft_printf</span>');
  const trail = out.slice(out.indexOf('class="ptrail"'), out.indexOf("</ol>"));
  expect(trail).not.toContain("<a");
});

test("the same project in progress twice gets two distinct keys", () => {
  const twice = { ...group, inProgress: [group.inProgress[0], group.inProgress[0]], finished: [] };
  expect(duplicateKeys(ProjectsCard({ groups: [twice], login: "alice" }))).toEqual([]);
});
