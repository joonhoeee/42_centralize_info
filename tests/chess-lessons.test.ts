import { Chess } from "chess.js";
import { LESSONS, acceptsMove } from "@/lib/chess/lessons";

const play = (c: Chess, m: string) => c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });

test("lesson ids are unique and every lesson has steps", () => {
  expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  for (const l of LESSONS) expect(l.steps.length).toBeGreaterThan(0);
});

for (const lesson of LESSONS)
  test(`every position and answer in "${lesson.title}" is legal and does what it says`, () => {
    lesson.steps.forEach((step, i) => {
      const where = `${lesson.id} step ${i + 1}`;
      if (!step.fen) return;
      const chess = new Chess(step.fen);
      expect(chess.fen().split(" ").slice(0, 4).join(" "), where).toBe(step.fen.split(" ").slice(0, 4).join(" "));
      if (step.kind === "read") return;
      expect(chess.isGameOver(), where).toBe(false);
      const legal = chess.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ""));
      if (Array.isArray(step.accept)) {
        for (const a of step.accept) {
          expect(legal, `${where}: ${a}`).toContain(a);
          expect(acceptsMove(step, a), where).toBe(true);
        }
        // Only the listed moves are accepted.
        const wrong = legal.filter((m) => !(step.accept as string[]).includes(m));
        for (const m of wrong) expect(acceptsMove(step, m), `${where}: ${m}`).toBe(false);
      }
      if (step.accept === "mate") {
        const mates = legal.filter((m) => {
          const c = new Chess(step.fen);
          play(c, m);
          return c.isCheckmate();
        });
        expect(mates.length, where).toBeGreaterThan(0);
      }
      if (step.line) {
        expect(Array.isArray(step.accept) && step.accept.length, where).toBe(1);
        const c = new Chess(step.fen);
        for (const m of [(step.accept as string[])[0], ...step.line]) play(c, m); // throws if illegal
      }
    });
  });

test("the fork and the skewer really win the queen", () => {
  const tactics = LESSONS.find((l) => l.id === "tactics")!;
  for (const step of tactics.steps) {
    if (step.kind !== "move" || !step.line) continue;
    const c = new Chess(step.fen);
    play(c, (step.accept as string[])[0]);
    expect(c.inCheck()).toBe(true);
    for (const m of step.line) play(c, m);
    expect(c.history({ verbose: true }).at(-1)!.captured).toBe("q");
  }
});
