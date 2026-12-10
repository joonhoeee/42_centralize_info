import { toPeers } from "@/lib/ft/trim";

const via = (src: string) => `/api/photo?src=${encodeURIComponent(src)}`;
const cadet = (id: number, login: string, small?: string) => ({ user: { id, login, image: small ? { versions: { small } } : null } });
const pu = (userId: number, project: string, status = "in_progress", cursus_ids = [21]) => ({ status, cursus_ids, project: { name: project }, user: { id: userId } });
const cadets = [cadet(1, "carol", "https://cdn.example/c.jpg"), cadet(2, "alice"), cadet(3, "bob")];

test("groups cadets by current project, biggest group first, logins A→Z", () => {
  expect(toPeers(cadets, [pu(1, "minishell"), pu(2, "minishell", "waiting_for_correction"), pu(3, "cub3d", "searching_a_group")])).toEqual([
    { project: "minishell", cadets: [{ login: "alice", photo: null }, { login: "carol", photo: via("https://cdn.example/c.jpg") }] },
    { project: "cub3d", cadets: [{ login: "bob", photo: null }] },
  ]);
});

test("equal-sized groups are ordered by project name", () => {
  expect(toPeers(cadets, [pu(1, "philosophers"), pu(2, "cub3d")]).map((g) => g.project)).toEqual(["cub3d", "philosophers"]);
});

test("finished rows, non-cursus-21 rows and people who are not active cadets are left out", () => {
  expect(toPeers(cadets, [pu(1, "libft", "finished"), pu(2, "C Piscine Shell 00", "in_progress", [9]), pu(99, "minishell")])).toEqual([]);
});

test("a cadet on two projects appears in both; two rows for one project count once", () => {
  expect(toPeers(cadets, [pu(2, "minishell"), pu(2, "minishell"), pu(2, "Exam Rank 03")])).toEqual([
    { project: "Exam Rank 03", cadets: [{ login: "alice", photo: null }] },
    { project: "minishell", cadets: [{ login: "alice", photo: null }] },
  ]);
});
