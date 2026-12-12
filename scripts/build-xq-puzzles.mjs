// Generates Chinese chess puzzles with Fairy-Stockfish (public/fsf), since there is no open xiangqi puzzle database.
// The engine plays imperfect games against itself (often picking its 2nd–4th choice, sometimes a random move);
// a position becomes a puzzle when the side to move has a forced mate in 1–3, or a clear material win, with only
// one good move at every step. Like Lichess puzzles, `fen` is the position before the opponent's move and
// `moves[0]` is that move. Ratings are estimates from the puzzle's kind and length.
//
//   node scripts/build-xq-puzzles.mjs <out.jsonl> <games> <seed>     (one worker; run several in parallel)
//   node scripts/build-xq-puzzles.mjs --merge <out.json> a.jsonl b.jsonl …
import { createRequire } from "node:module";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

if (process.argv[2] === "--merge") {
  const [, , , out, ...parts] = process.argv;
  const seen = new Set();
  const all = [];
  for (const f of parts)
    for (const line of readFileSync(f, "utf8").split("\n").filter(Boolean)) {
      const p = JSON.parse(line);
      delete p.side; // only for the log
      const key = p.fen.split(" ").slice(0, 2).join(" ");
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(p);
    }
  all.sort((a, b) => a.rating - b.rating);
  writeFileSync(out, JSON.stringify(all));
  const by = {};
  for (const p of all) for (const t of p.themes) by[t] = (by[t] ?? 0) + 1;
  console.log(`${all.length} puzzles`, by);
  process.exit(0);
}

const [out, gamesArg = "20", seedArg = "1"] = process.argv.slice(2);
if (!out) throw new Error("Pass an output file.");
let seed = Number(seedArg) * 7919 + 13;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

delete globalThis.fetch; // the Emscripten loader would try to fetch the .wasm instead of reading it
const require = createRequire(import.meta.url);
const Stockfish = require(new URL("../public/fsf/stockfish.js", import.meta.url).pathname);
const sf = await Stockfish();
let onLine = null;
sf.addMessageListener((line) => onLine?.(line));
const send = (cmd) => sf.postMessage(cmd);

/** Sends commands and collects output lines until `done(line)` is true. */
function ask(cmds, done) {
  return new Promise((resolve) => {
    const lines = [];
    onLine = (line) => {
      lines.push(line);
      if (done(line)) {
        onLine = null;
        resolve(lines);
      }
    };
    for (const c of cmds) send(c);
  });
}

await ask(["uci"], (l) => l === "uciok");
send("setoption name UCI_Variant value xiangqi");
await ask(["isready"], (l) => l === "readyok");

const START = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
const pos = (moves) => `position fen ${START}${moves.length ? " moves " + moves.join(" ") : ""}`;

async function legal(moves) {
  const lines = await ask([pos(moves), "go perft 1"], (l) => l.startsWith("Nodes searched"));
  return lines.map((l) => /^([a-i]\d+[a-i]\d+): 1$/.exec(l)?.[1]).filter(Boolean);
}
async function fen(moves) {
  const lines = await ask([pos(moves), "d", "isready"], (l) => l === "readyok");
  return lines.find((l) => l.startsWith("Fen: ")).slice(5).trim();
}
/** The engine's top `multipv` lines: {rank, mate (moves, + for the side to move) | null, cp, pv}. */
async function analyse(moves, depth, multipv) {
  send(`setoption name MultiPV value ${multipv}`);
  const lines = await ask([pos(moves), `go depth ${depth}`], (l) => l.startsWith("bestmove"));
  const best = new Map();
  for (const l of lines) {
    if (!l.startsWith("info") || / (upper|lower)bound /.test(l)) continue;
    const rank = Number(/ multipv (\d+)/.exec(l)?.[1] ?? 1);
    const s = / score (cp|mate) (-?\d+)/.exec(l);
    const pv = / pv (.+)$/.exec(l)?.[1].trim().split(/\s+/);
    if (!s || !pv) continue;
    best.set(rank, { rank, mate: s[1] === "mate" ? Number(s[2]) : null, cp: s[1] === "cp" ? Number(s[2]) : null, pv });
  }
  return [...best.values()].sort((a, b) => a.rank - b.rank);
}
const value = (l) => (l ? (l.mate !== null ? (l.mate > 0 ? 100000 - l.mate : -100000 - l.mate) : l.cp) : -Infinity);

/** A mate in n for the side to move, with the only good move at every one of its turns. */
async function uniqueMate(moves, n) {
  const line = [];
  let at = [...moves];
  for (let k = n; k >= 1; k--) {
    const [top, second] = await analyse(at, 14, 2);
    if (!top || top.mate === null || top.mate <= 0 || top.mate > k) return null;
    // Another move that mates at least as fast (or, on the last move, any other mate) makes it ambiguous.
    if (second && second.mate !== null && second.mate > 0 && second.mate <= k && k > 1) return null;
    if (second && second.mate === 1 && k === 1) return null;
    line.push(top.pv[0]);
    at = [...at, top.pv[0]];
    if (k === 1) break;
    const [reply] = await analyse(at, 12, 1);
    if (!reply) return null;
    line.push(reply.pv[0]);
    at = [...at, reply.pv[0]];
  }
  return line;
}

/** The square a move lands on: "h3e3" → "e3", "b10c8" → "c8". */
const dest = (uci) => /^[a-i]\d+([a-i]\d+)$/.exec(uci)[1];

const isCapture = (f, uci) => {
  // A capture: the destination square holds a piece in the FEN.
  const m = /^([a-i])(\d+)([a-i])(\d+)$/.exec(uci);
  const rows = f.split(" ")[0].split("/");
  const row = rows[10 - Number(m[4])];
  let file = 0;
  for (const ch of row.match(/\d+|[a-zA-Z]/g)) {
    if (/\d/.test(ch)) file += Number(ch);
    else {
      if ("abcdefghi"[file] === m[3]) return true;
      file++;
    }
  }
  return false;
};

let made = 0;
const GAMES = Number(gamesArg);
for (let g = 0; g < GAMES; g++) {
  const moves = [];
  let lastPuzzle = -10;
  let prevEval = 0; // the side to move's eval before the last move, from its own view
  for (let ply = 0; ply < 160; ply++) {
    const options = await legal(moves);
    if (!options.length) break;
    if (ply >= 6 && ply - lastPuzzle >= 6) {
      const [top, second] = await analyse(moves, 10, 2);
      const mover = moves.length % 2 === 0 ? "w" : "b";
      if (top?.mate !== null && top?.mate > 0 && top.mate <= 3) {
        const line = await uniqueMate(moves, top.mate);
        if (line) {
          const before = await fen(moves.slice(0, -1));
          const startFen = await fen(moves);
          const n = (line.length + 1) / 2;
          const quiet = !isCapture(startFen, line[0]);
          const base = { 1: 700, 2: 1250, 3: 1650 }[n];
          const rating = Math.round(base + (quiet ? 150 : 0) + (rand() - 0.5) * 200);
          appendFileSync(out, JSON.stringify({ id: `x${seedArg}-${made}`, fen: before, moves: [moves.at(-1), ...line], rating, themes: [`mateIn${n}`, "mate", ply < 40 ? "opening" : ply < 90 ? "middlegame" : "endgame"], side: mover }) + "\n");
          made++;
          lastPuzzle = ply;
        }
      } else if (top && top.mate === null && top.cp >= 250 && top.cp <= 1500 && value(top) - value(second) >= 250 && prevEval <= 150) {
        // A clear material win the opponent just allowed: the move must be the only good one, and win something.
        const startFen = await fen(moves);
        const [confirm, other] = await analyse(moves, 14, 2);
        // Taking back on the square the opponent just captured on is too plain to be a puzzle.
        const recapture = confirm && dest(confirm.pv[0]) === dest(moves.at(-1));
        if (confirm && !recapture && confirm.pv[0] === top.pv[0] && confirm.mate === null && confirm.cp >= 250 && value(confirm) - value(other) >= 250) {
          const line = [confirm.pv[0]];
          // Take the line to the next solver move when that one is also the only good one.
          if (confirm.pv.length >= 3) {
            const at = [...moves, confirm.pv[0], confirm.pv[1]];
            const [a, b] = await analyse(at, 12, 2);
            if (a && a.pv[0] === confirm.pv[2] && value(a) - value(b) >= 200) line.push(confirm.pv[1], confirm.pv[2]);
          }
          const captures = line.filter((_, i) => i % 2 === 0).some((u, i) => i === 0 && isCapture(startFen, u));
          const before = await fen(moves.slice(0, -1));
          const rating = Math.round((line.length === 1 ? 1050 : 1450) + (captures ? 0 : 200) + (rand() - 0.5) * 200);
          appendFileSync(out, JSON.stringify({ id: `x${seedArg}-${made}`, fen: before, moves: [moves.at(-1), ...line], rating, themes: ["material", ply < 40 ? "opening" : ply < 90 ? "middlegame" : "endgame"], side: mover }) + "\n");
          made++;
          lastPuzzle = ply;
        }
      }
      prevEval = top ? -value(top) : 0;
    }
    // Pick the next move: usually one of the engine's top four, sometimes anything.
    let next;
    if (rand() < 0.25) next = options[Math.floor(rand() * options.length)];
    else {
      const cands = await analyse(moves, 4, 4);
      next = cands.length ? cands[Math.min(cands.length - 1, Math.floor(rand() ** 1.6 * cands.length))].pv[0] : options[0];
    }
    moves.push(next);
  }
  console.log(`game ${g + 1}/${GAMES}: ${made} puzzles so far`);
}
process.exit(0);
