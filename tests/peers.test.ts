import { toPeers } from "@/lib/ft/trim";
import { filterPeers } from "@/lib/view";

const via = (src: string) => `/api/photo?src=${encodeURIComponent(src)}`;
const cadet = (id: number, login: string, small?: string) => ({ user: { id, login, image: small ? { versions: { small } } : null } });
const pu = (userId: number, project: string, status = "in_progress", cursus_ids = [21]) => ({ status, cursus_ids, project: { name: project }, user: { id: userId } });
const cadets = [cadet(1, "carol", "https://cdn.example/c.jpg"), cadet(2, "alice"), cadet(3, "bob")];

test("groups cadets by current project, projects A→Z, logins A→Z", () => {
  expect(toPeers(cadets, [pu(1, "minishell"), pu(2, "minishell", "waiting_for_correction"), pu(3, "cub3d", "searching_a_group")])).toEqual([
    { project: "cub3d", cadets: [{ login: "bob", photo: null }] },
    { project: "minishell", cadets: [{ login: "alice", photo: null }, { login: "carol", photo: via("https://cdn.example/c.jpg") }] },
  ]);
});

test("projects are A→Z whatever their size or capital letters", () => {
  expect(toPeers(cadets, [pu(1, "philosophers"), pu(2, "philosophers"), pu(3, "Libft"), pu(1, "cub3d")]).map((g) => g.project)).toEqual(["cub3d", "Libft", "philosophers"]);
});

test("exams are not projects: anything named with 'exam' is left out", () => {
  expect(toPeers(cadets, [pu(1, "Exam Rank 02"), pu(2, "exam rank 05"), pu(3, "Libft")]).map((g) => g.project)).toEqual(["Libft"]);
});

test("finished rows, non-cursus-21 rows and people who are not active cadets are left out", () => {
  expect(toPeers(cadets, [pu(1, "libft", "finished"), pu(2, "C Piscine Shell 00", "in_progress", [9]), pu(99, "minishell")])).toEqual([]);
});

test("a cadet on two projects appears in both; two rows for one project count once", () => {
  expect(toPeers(cadets, [pu(2, "minishell"), pu(2, "minishell"), pu(2, "cub3d")])).toEqual([
    { project: "cub3d", cadets: [{ login: "alice", photo: null }] },
    { project: "minishell", cadets: [{ login: "alice", photo: null }] },
  ]);
});

test("each group keeps the project's slug, and filtering by login keeps it too", () => {
  const groups = toPeers(cadets, [{ ...pu(1, "minishell"), project: { name: "minishell", slug: "42cursus-minishell" } }]);
  expect(groups[0].slug).toBe("42cursus-minishell");
  expect(filterPeers(groups, groups[0].cadets[0].login)[0].slug).toBe("42cursus-minishell");
});
