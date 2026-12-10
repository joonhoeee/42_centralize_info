import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProjectName } from "@/components/ProjectName";
import { projectPageUrl, userProjectUrl } from "@/lib/intra";

test("intra addresses: a person's page for a project, and the project's own page", () => {
  expect(userProjectUrl("42cursus-minishell", "alice")).toBe("https://projects.intra.42.fr/42cursus-minishell/alice");
  expect(projectPageUrl("libft")).toBe("https://projects.intra.42.fr/projects/libft");
  expect(projectPageUrl("a b/c")).toBe("https://projects.intra.42.fr/projects/a%20b%2Fc");
});

test("ProjectName links to the person's page in a new tab, to the project page with no login, and is plain text with no slug", () => {
  const draw = (props: object) => renderToStaticMarkup(createElement(ProjectName, props as never));
  expect(draw({ name: "Libft", slug: "libft", login: "alice" })).toBe(
    '<a class="project-link" href="https://projects.intra.42.fr/libft/alice" target="_blank" rel="noreferrer">Libft</a>',
  );
  expect(draw({ name: "Libft", slug: "libft" })).toContain('href="https://projects.intra.42.fr/projects/libft"');
  expect(draw({ name: "Libft" })).toBe("Libft");
});
