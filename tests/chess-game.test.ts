import {
  answer,
  canClaim,
  cancel,
  cannotMate,
  checkIn,
  claimAbandoned,
  clockAt,
  join,
  move,
  newCode,
  newLobby,
  offer,
  resign,
  settle,
  type GameRecord,
  type Outcome,
} from "@/lib/chess/game";
import { DEFAULT_SETTINGS, type LobbySettings } from "@/lib/chess/settings";

const T0 = 1_000_000;

function ok(o: Outcome): GameRecord {
  if (!o.ok) throw new Error(`refused (${o.status}): ${o.message}`);
  return o.game;
}
/** alice made the lobby as White, bob joined at `now`. */
function started(settings: Partial<LobbySettings> = {}, now = T0): GameRecord {
  return ok(join(newLobby("g1", "alice", { ...DEFAULT_SETTINGS, side: "w", ...settings }, null, now), "bob", now, () => 0));
}
/** Plays the moves in order, each by whoever's turn it is, all at `now`. */
function play(g: GameRecord, moves: string[], now = T0): GameRecord {
  for (const uci of moves) g = ok(move(g, g.moves.length % 2 ? g.black! : g.white!, uci, g.moves.length, now));
  return g;
}

test("joining fixes sides and starts the game", () => {
  const g = started();
  expect(g).toMatchObject({ white: "alice", black: "bob", status: "playing", clocks: { w: 300_000, b: 300_000 }, turnStartedAt: T0 });
  expect(g.seen).toEqual({ alice: T0, bob: T0 });
});

test("random side: rand below 0.5 gives the creator White, otherwise Black", () => {
  const lobby = newLobby("g1", "alice", DEFAULT_SETTINGS, null, T0);
  expect(ok(join(lobby, "bob", T0, () => 0.49))).toMatchObject({ white: "alice", black: "bob" });
  expect(ok(join(lobby, "bob", T0, () => 0.5))).toMatchObject({ white: "bob", black: "alice" });
  const asBlack = newLobby("g1", "alice", { ...DEFAULT_SETTINGS, side: "b" }, null, T0);
  expect(ok(join(asBlack, "bob", T0, () => 0))).toMatchObject({ white: "bob", black: "alice" });
});

test("no clock: clocks are null", () => {
  expect(started({ time: "none" }).clocks).toBeNull();
});

test("you cannot join your own lobby, or one that has started", () => {
  const lobby = newLobby("g1", "alice", DEFAULT_SETTINGS, null, T0);
  expect(join(lobby, "alice", T0, () => 0)).toMatchObject({ ok: false, status: 400 });
  expect(join(started(), "carol", T0, () => 0)).toMatchObject({ ok: false, status: 409 });
});

test("a legal move is accepted; out of turn, stale, illegal or a stranger is refused", () => {
  const g = started();
  expect(move(g, "bob", "e7e5", 0, T0)).toMatchObject({ ok: false, status: 400 });
  expect(move(g, "alice", "e2e4", 1, T0)).toMatchObject({ ok: false, status: 409 });
  expect(move(g, "alice", "e2e5", 0, T0)).toMatchObject({ ok: false, status: 400 });
  expect(move(g, "alice", "zz", 0, T0)).toMatchObject({ ok: false, status: 400 });
  expect(move(g, "carol", "e2e4", 0, T0)).toMatchObject({ ok: false, status: 403 });
  const after = ok(move(g, "alice", "e2e4", 0, T0));
  expect(after.moves).toEqual(["e2e4"]);
  expect(g.moves).toEqual([]); // the input is not changed
});

test("promotion needs a piece", () => {
  const g = play(started(), ["a2a4", "h7h5", "a4a5", "h5h4", "a5a6", "h4h3", "a6b7", "h3g2"]);
  expect(move(g, "alice", "b7a8", 8, T0)).toMatchObject({ ok: false, status: 400 });
  expect(ok(move(g, "alice", "b7a8n", 8, T0)).moves.at(-1)).toBe("b7a8n");
});

test("castling and en passant are ordinary moves", () => {
  const g = play(started(), ["e2e4", "a7a6", "e4e5", "d7d5", "e5d6", "a6a5", "g1f3", "a5a4", "f1e2", "a4a3", "e1g1"]);
  expect(g.moves).toHaveLength(11);
});

test("first moves do not use the clock; later moves do, plus the increment", () => {
  let g = ok(move(started(), "alice", "e2e4", 0, T0 + 10_000));
  g = ok(move(g, "bob", "e7e5", 1, T0 + 20_000));
  expect(g.clocks).toEqual({ w: 300_000, b: 300_000 });
  g = ok(move(g, "alice", "g1f3", 2, T0 + 25_000));
  expect(g.clocks).toEqual({ w: 300_000 - 5_000 + 3_000, b: 300_000 });
  expect(clockAt(g, T0 + 27_000)).toEqual({ w: 298_000, b: 298_000 });
});

test("no first move within 30 s aborts", () => {
  const g = started();
  expect(settle(g, T0 + 30_000)).toBe(g);
  expect(settle(g, T0 + 30_001).status).toBe("aborted");
  const one = ok(move(g, "alice", "e2e4", 0, T0 + 1_000));
  expect(settle(one, T0 + 31_001).status).toBe("aborted");
  expect(settle(one, T0 + 31_001).result).toBeNull();
});

test("a flag found late ends at the moment it fell", () => {
  const g = settle(play(started(), ["e2e4", "e7e5"]), T0 + 10 * 3_600_000);
  expect(g.status).toBe("over");
  expect(g.result).toEqual({ winner: "b", reason: "timeout", at: T0 + 300_000 });
  expect(clockAt(g, T0 + 10 * 3_600_000)).toEqual({ w: 0, b: 300_000 });
});

test("a move sent after the flag fell is refused", () => {
  const g = play(started(), ["e2e4", "e7e5"]);
  expect(move(settle(g, T0 + 400_000), "alice", "g1f3", 2, T0 + 400_000)).toMatchObject({ ok: false, status: 400 });
});

test("only a king, or a king and one minor piece, cannot mate", () => {
  expect(cannotMate("8/8/8/4k3/8/8/8/4K2R w - - 0 1", "b")).toBe(true);
  expect(cannotMate("8/8/8/4k3/8/8/8/4K2R w - - 0 1", "w")).toBe(false);
  expect(cannotMate("8/8/8/4k3/8/8/8/4KB2 w - - 0 1", "w")).toBe(true);
  expect(cannotMate("8/8/8/4k3/8/8/8/3NKB2 w - - 0 1", "w")).toBe(false);
});

test("checkmate ends the game", () => {
  const g = play(started(), ["f2f3", "e7e5", "g2g4", "d8h4"]);
  expect(g.status).toBe("over");
  expect(g.result).toEqual({ winner: "b", reason: "checkmate", at: T0 });
});

test("resigning loses, even before the first move", () => {
  expect(ok(resign(started(), "alice", T0)).result).toEqual({ winner: "b", reason: "resign", at: T0 });
  expect(resign(started(), "carol", T0)).toMatchObject({ ok: false, status: 403 });
});

test("only the creator can cancel, and only while waiting", () => {
  const lobby = newLobby("g1", "alice", DEFAULT_SETTINGS, null, T0);
  expect(ok(cancel(lobby, "alice")).status).toBe("cancelled");
  expect(cancel(lobby, "bob")).toMatchObject({ ok: false, status: 403 });
  expect(cancel(started(), "alice")).toMatchObject({ ok: false, status: 400 });
});

test("takeback after the opponent replied undoes two plies and restores clocks", () => {
  let g = play(started({ takebacks: true }), ["e2e4", "e7e5"]);
  g = ok(move(g, "alice", "g1f3", 2, T0 + 5_000));
  g = ok(move(g, "bob", "b8c6", 3, T0 + 10_000));
  expect(g.clocks).toEqual({ w: 298_000, b: 298_000 }); // each: 5 s used, 3 s added
  g = ok(offer(g, "alice", "takeback", T0 + 11_000));
  expect(g.offer).toEqual({ kind: "takeback", by: "w" });
  g = ok(answer(g, "bob", true, T0 + 12_000));
  expect(g.moves).toEqual(["e2e4", "e7e5"]);
  expect(g.clocks).toEqual({ w: 300_000, b: 300_000 });
  expect(g.snapshots).toHaveLength(2);
  expect(g.turnStartedAt).toBe(T0 + 12_000);
  expect(g.offer).toBeNull();
});

test("takeback before the opponent replied undoes one ply", () => {
  let g = play(started({ takebacks: true }), ["e2e4"]);
  g = ok(answer(ok(offer(g, "alice", "takeback", T0)), "bob", true, T0));
  expect(g.moves).toEqual([]);
});

test("takeback with no move of your own, or with takebacks off, is refused", () => {
  const g = play(started({ takebacks: true }), ["e2e4"]);
  expect(offer(g, "bob", "takeback", T0)).toMatchObject({ ok: false, status: 400 });
  expect(offer(play(started(), ["e2e4"]), "alice", "takeback", T0)).toMatchObject({ ok: false, status: 400 });
});

test("draw by agreement; only the other player can answer; one offer at a time", () => {
  const offered = ok(offer(started(), "alice", "draw", T0));
  expect(answer(offered, "alice", true, T0)).toMatchObject({ ok: false, status: 403 });
  expect(offer(offered, "bob", "draw", T0)).toMatchObject({ ok: false, status: 400 });
  expect(ok(answer(offered, "bob", false, T0)).offer).toBeNull();
  const drawn = ok(answer(offered, "bob", true, T0));
  expect(drawn).toMatchObject({ status: "over", result: { winner: null, reason: "agreement", at: T0 } });
});

test("a move clears a pending offer", () => {
  const offered = ok(offer(started(), "bob", "draw", T0));
  expect(ok(move(offered, "alice", "e2e4", 0, T0)).offer).toBeNull();
});

test("claim needs a no-clock game and 90 s gone on their turn", () => {
  const g = play(started({ time: "none" }), ["e2e4", "e7e5", "g1f3"]);
  expect(canClaim(g, "alice", T0 + 90_000)).toBe(false);
  expect(canClaim(g, "alice", T0 + 90_001)).toBe(true);
  expect(canClaim(g, "bob", T0 + 90_001)).toBe(false);
  expect(canClaim(started(), "alice", T0 + 600_000)).toBe(false); // clocked
  expect(claimAbandoned(g, "alice", T0 + 90_000)).toMatchObject({ ok: false, status: 400 });
  expect(ok(claimAbandoned(g, "alice", T0 + 90_001)).result).toEqual({ winner: "w", reason: "abandoned", at: T0 + 90_001 });
});

test("waiting lobby expires 90 s after the creator's last check-in", () => {
  let lobby = newLobby("g1", "alice", DEFAULT_SETTINGS, null, T0);
  lobby = checkIn(lobby, "alice", T0 + 20_000);
  expect(settle(lobby, T0 + 110_000).status).toBe("waiting");
  expect(settle(lobby, T0 + 110_001).status).toBe("cancelled");
});

test("check-in only rewrites a check-in older than 5 s", () => {
  const g = started();
  expect(checkIn(g, "alice", T0 + 5_000)).toBe(g);
  expect(checkIn(g, "alice", T0 + 5_001).seen.alice).toBe(T0 + 5_001);
  expect(checkIn(g, "carol", T0 + 9_000)).toBe(g);
});

test("codes are 6 characters with no look-alike letters", () => {
  let i = 0;
  const code = newCode(() => (i++ * 0.13) % 1);
  expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
});
