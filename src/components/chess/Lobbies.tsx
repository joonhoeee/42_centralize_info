"use client";

import "./chess.css";
import { useCallback, useEffect, useState } from "react";
import type { LobbyList } from "@/app/api/chess/lobbies/route";
import { DEFAULT_SETTINGS, TIME_CONTROLS, type LobbySettings } from "@/lib/chess/settings";
import type { GameView } from "@/lib/chess/view";
import { LiveGame } from "./LiveGame";
import { useKit } from "./kit";

const LIST_POLL_MS = 2000;

async function post<T>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try {
    const res = await fetch(url, { method: "POST", body: JSON.stringify(body) });
    if (res.status === 401) {
      window.location.assign("/signin");
      return { ok: false, message: "Sign in again." };
    }
    const data = await res.json();
    return res.ok ? { ok: true, data: data as T } : { ok: false, message: data?.error?.message ?? "That didn't work." };
  } catch {
    return { ok: false, message: "Can't reach the server. Check your connection." };
  }
}

function Seg<T extends string | boolean>({ label, value, options, set }: { label: string; value: T; options: [T, string][]; set(v: T): void }) {
  return (
    <fieldset className="chess-seg">
      <legend>{label}</legend>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => set(v)}>
          {text}
        </button>
      ))}
    </fieldset>
  );
}

/** The lobby settings, starting on the defaults. */
export function CreateForm({ onCreated }: { onCreated(v: GameView): void }) {
  const [s, setS] = useState<LobbySettings>(DEFAULT_SETTINGS);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kit = useKit();
  const set = <K extends keyof LobbySettings>(k: K) => (v: LobbySettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const create = async () => {
    setBusy(true);
    const r = await post<GameView>(`${kit.api}/lobbies`, s);
    setBusy(false);
    if (r.ok) onCreated(r.data);
    else setError(r.message);
  };
  return (
    <div className="chess-form">
      <Seg label="You play" value={s.side} set={set("side")} options={[["random", "Random"], ["w", kit.sides.w], ["b", kit.sides.b]]} />
      <Seg label="Time" value={s.time} set={set("time")} options={TIME_CONTROLS.map((t) => [t.id, t.label])} />
      <Seg label="Who can join" value={s.visibility} set={set("visibility")} options={[["public", "Public"], ["private", "Private"]]} />
      <Seg label="Rating" value={s.rated} set={set("rated")} options={[[true, "Rated"], [false, "Casual"]]} />
      <Seg label="Takebacks" value={s.takebacks} set={set("takebacks")} options={[[false, "Off"], [true, "On"]]} />
      {error && <p className="error">{error}</p>}
      <button type="button" className="primary" disabled={busy} onClick={create}>
        Create lobby
      </button>
    </div>
  );
}


/** Lobbies: make one, or join someone else's. While your own lobby waits, it shows here until someone joins. */
export function Lobbies({ login, onGame, onBack }: { login: string; onGame(id: string): void; onBack(): void }) {
  const [tab, setTab] = useState<"join" | "create">("join");
  const [list, setList] = useState<LobbyList | null>(null);
  const [waiting, setWaiting] = useState<GameView | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const kit = useKit();
  const sideText = { white: `You'd play ${kit.sides.w}`, black: `You'd play ${kit.sides.b}`, random: "Random sides" };

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${kit.api}/lobbies`, { cache: "no-store" });
      if (res.status === 401) return window.location.assign("/signin");
      const body = await res.json();
      if (!res.ok) return setError(body?.error?.message ?? "Can't load the lobbies.");
      const l = body as LobbyList;
      setList(l);
      setError(null);
      if (l.mine?.status === "playing") onGame(l.mine.id);
      else if (l.mine && !waiting) {
        const g = await fetch(`${kit.api}/games/${l.mine.id}`, { cache: "no-store" });
        if (g.ok) setWaiting((await g.json()) as GameView);
      }
    } catch {
      setError("Can't reach the server. Check your connection.");
    }
  }, [onGame, waiting, kit.api]);

  useEffect(() => {
    if (waiting) return;
    refresh();
    const t = setInterval(refresh, LIST_POLL_MS);
    return () => clearInterval(t);
  }, [refresh, waiting]);

  const join = async (body: { id: string } | { code: string }) => {
    const r = await post<GameView>(`${kit.api}/join`, body);
    if (r.ok) onGame(r.data.id);
    else setError(r.message);
  };

  if (waiting) return <Waiting lobby={waiting} onStart={() => onGame(waiting.id)} onClosed={() => setWaiting(null)} />;

  return (
    <section className="card chess-lobbies">
      <h1>Play other cadets</h1>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "join"} onClick={() => setTab("join")}>
          Join lobby
        </button>
        <button type="button" role="tab" aria-selected={tab === "create"} onClick={() => setTab("create")}>
          Create lobby
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {tab === "create" ? (
        <CreateForm onCreated={setWaiting} />
      ) : (
        <>
          {!list && <p className="muted">Loading…</p>}
          {list && !list.lobbies.length && <p className="muted">No open lobbies right now. Create one, or join a friend&apos;s with a code.</p>}
          {list && list.lobbies.length > 0 && (
            <ul className="chess-lobby-list">
              {list.lobbies.map((l) => (
                <li key={l.id}>
                  <span className="chess-name">{l.creator}</span>
                  <span className="muted">
                    {l.rating}
                    {l.provisional ? "?" : ""}
                  </span>
                  <span>{TIME_CONTROLS.find((t) => t.id === l.time)!.label}</span>
                  <span>{l.rated ? "Rated" : "Casual"}</span>
                  <span className="muted">{sideText[l.joinerSide]}</span>
                  <button type="button" className="primary" onClick={() => join({ id: l.id })}>
                    Join
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="chess-code"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) join({ code });
            }}
          >
            <label>
              Private code{" "}
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} autoComplete="off" spellCheck={false} />
            </label>{" "}
            <button type="submit">Join</button>
          </form>
        </>
      )}
      <p className="muted">Signed in as {login}.</p>
      <button type="button" className="link" onClick={onBack}>
        ‹ Back
      </button>
    </section>
  );
}

/** Your lobby, waiting for someone to join. Checking in keeps it open; closing the page closes it after 90 s. */
function Waiting({ lobby, onStart, onClosed }: { lobby: GameView; onStart(): void; onClosed(): void }) {
  const [view, setView] = useState(lobby);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const kit = useKit();

  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const res = await fetch(`${kit.api}/games/${lobby.id}`, { cache: "no-store" });
        if (!res.ok) return;
        const v = (await res.json()) as GameView;
        setView(v);
        if (v.status === "playing") onStart();
        else if (v.status !== "waiting") onClosed();
      } catch {
        setError("Can't reach the server. Check your connection.");
      }
    }, LIST_POLL_MS);
    return () => clearInterval(t);
  }, [lobby.id, onStart, onClosed, kit.api]);

  const link = view.code ? `${typeof window === "undefined" ? "" : window.location.origin}${kit.page}/join/${view.code}` : null;
  const s = view.settings;
  return (
    <section className="card chess-lobbies">
      <h1>Waiting for an opponent…</h1>
      <p>
        {TIME_CONTROLS.find((t) => t.id === s.time)!.label} · {s.rated ? "Rated" : "Casual"} · you play {s.side === "random" ? "a random side" : s.side === "w" ? kit.sides.w : kit.sides.b}
        {s.takebacks ? " · takebacks on" : ""} · {s.visibility === "public" ? "listed for everyone" : "private"}
      </p>
      {view.code && link && (
        <p className="chess-share">
          Code <strong className="chess-code-text">{view.code}</strong> ·{" "}
          <button
            type="button"
            className="link"
            onClick={() => {
              navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {});
            }}
          >
            {copied ? "Link copied" : "Copy link"}
          </button>
        </p>
      )}
      {error && <p className="error">{error}</p>}
      <button
        type="button"
        onClick={async () => {
          const r = await post<GameView>(`${kit.api}/games/${lobby.id}`, { action: "cancel" });
          if (r.ok) onClosed();
          else setError(r.message);
        }}
      >
        Cancel lobby
      </button>
    </section>
  );
}

/** /chess/join/<code>: join a friend's private lobby straight from their link. */
export function JoinByCode({ code, login }: { code: string; login: string }) {
  const kit = useKit();
  const [state, setState] = useState<{ kind: "joining" } | { kind: "game"; id: string } | { kind: "error"; message: string }>({ kind: "joining" });
  useEffect(() => {
    post<GameView>(`${kit.api}/join`, { code }).then((r) => setState(r.ok ? { kind: "game", id: r.data.id } : { kind: "error", message: r.message }));
  }, [code, kit.api]);
  return (
    <main className="chess-page">
      {state.kind === "joining" && <p className="muted">Joining…</p>}
      {state.kind === "game" && <LiveGame id={state.id} login={login} onExit={() => window.location.assign(kit.page)} />}
      {state.kind === "error" && (
        <section className="card chess-lobbies">
          <p className="error">{state.message}</p>
          <a href={kit.page}>Go to {kit.title}</a>
        </section>
      )}
    </main>
  );
}
