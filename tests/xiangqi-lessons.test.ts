import { XQ_LESSONS, acceptsXqMove } from "@/lib/xiangqi/lessons";
import { Game, moveUci, parseFen, toFen } from "@/lib/xiangqi/rules";

test("lesson ids are unique and every lesson has steps", () => {
  expect(new Set(XQ_LESSONS.map((l) => l.id)).size).toBe(XQ_LESSONS.length);
  for (const l of XQ_LESSONS) expect(l.steps.length).toBeGreaterThan(0);
});

for (const lesson of XQ_LESSONS)
  test(`every position and answer in "${lesson.title}" is legal and does what it says`, () => {
    lesson.steps.forEach((step, i) => {
      const where = `${lesson.id} step ${i + 1}`;
      if (!step.fen) return;
      expect(toFen(parseFen(step.fen)).split(" ")[0], where).toBe(step.fen.split(" ")[0]);
      const game = new Game(step.fen);
      if (step.kind === "read") return;
      expect(game.end(), where).toBeNull();
      const legal = game.legal().map(moveUci);
      if (Array.isArray(step.accept)) {
        for (const a of step.accept) expect(legal, `${where}: ${a}`).toContain(a);
        const others = legal.filter((m) => !(step.accept as string[]).includes(m));
        for (const m of others) expect(acceptsXqMove(step, m), `${where}: ${m}`).toBe(false);
      }
      if (step.accept === "mate" || step.accept === "win") expect(legal.filter((m) => acceptsXqMove(step, m)).length, where).toBeGreaterThan(0);
      // A step that asks for checkmate with a listed move: that move really mates.
      if (/[Cc]heckmate/.test(step.text) && Array.isArray(step.accept))
        for (const a of step.accept) expect(new Game(step.fen, [a]).end()?.reason, `${where}: ${a}`).toBe("checkmate");
      if (step.line) {
        expect(Array.isArray(step.accept) && step.accept.length, where).toBe(1);
        expect(() => new Game(step.fen, [(step.accept as string[])[0], ...step.line!]), where).not.toThrow();
      }
    });
  });
