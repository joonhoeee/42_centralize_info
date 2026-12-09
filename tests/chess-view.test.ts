import { join, move, newLobby, type GameRecord, type Outcome } from "@/lib/chess/game";
import { DEFAULT_SETTINGS } from "@/lib/chess/settings";
import { viewFor } from "@/lib/chess/view";

const T0 = 1_000_000;
const ok = (o: Outcome): GameRecord => {
  if (!o.ok) throw new Error(o.message);
  return o.game;
};
const lobby = newLobby("g1", "alice", { ...DEFAULT_SETTINGS, side: "w", visibility: "private" }, "ABC234", T0);
const game = ok(join(lobby, "bob", T0, () => 0));

test("the creator sees the code; the opponent does not", () => {
  expect(viewFor(lobby, "alice", [], T0).code).toBe("ABC234");
  expect(viewFor(lobby, "bob", [], T0).code).toBeNull();
  expect(viewFor(game, "alice", [], T0).you).toBe("w");
  expect(viewFor(game, "bob", [], T0).you).toBe("b");
});

test("clocks are live: time since the turn started is taken off the mover", () => {
  let g = ok(move(game, "alice", "e2e4", 0, T0));
  g = ok(move(g, "bob", "e7e5", 1, T0));
  expect(viewFor(g, "bob", [], T0 + 4_000)).toMatchObject({ clocks: { w: 296_000, b: 300_000 }, serverNow: T0 + 4_000 });
});

test("a player with no rating row shows 1200, provisional", () => {
  const v = viewFor(game, "alice", [{ login: "bob", rating: 1310, games: 12, wins: 8, draws: 1, losses: 3 }], T0);
  expect(v.white).toEqual({ login: "alice", rating: 1200, provisional: true });
  expect(v.black).toEqual({ login: "bob", rating: 1310, provisional: false });
  expect(viewFor(lobby, "bob", [], T0).white).toBeNull();
});

test("a lobby shows its creator to others before anyone has joined", () => {
  expect(viewFor(lobby, "bob", [], T0)).toMatchObject({ status: "waiting", creator: { login: "alice", rating: 1200, provisional: true }, you: null });
});
