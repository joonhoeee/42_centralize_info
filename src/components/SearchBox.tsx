"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { messageFor } from "@/lib/messages";
import { cleanLogin, searchText } from "@/lib/profile";
import type { ApiError, Envelope, Suggestion } from "@/lib/types";

const TYPING_PAUSE_MS = 300;

/** Type a login or a name to open that student's profile. Matching 42KL students appear underneath as you type. */
export function SearchBox() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [matches, setMatches] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(-1);
  const warmed = useRef(false);

  // Ask for matches once typing pauses, so each keystroke does not cost a request.
  useEffect(() => {
    const wanted = searchText(text);
    if (!wanted) {
      setMatches([]);
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(wanted)}`);
        if (!res.ok || !current) return;
        setMatches(((await res.json()) as Envelope<Suggestion[]>).data);
        setPicked(-1);
        setOpen(true);
      } catch {
        // No suggestions is fine: Search still works.
      }
    }, TYPING_PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text]);

  function go(login: string) {
    setOpen(false);
    router.push(`/u/${login}`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (open && picked >= 0 && matches[picked]) {
      go(matches[picked].login);
      return;
    }
    if (busy || !text.trim()) return;
    const login = cleanLogin(text);
    // A name, or part of a login, was typed: open the best match.
    if (matches.length && !matches.some((m) => m.login === login)) {
      go(matches[0].login);
      return;
    }
    if (!login) {
      setProblem(messageFor("notfound", text.trim()));
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      // Check the login exists first, so a typo shows a message here instead of an empty page.
      const res = await fetch(`/api/users/${login}`);
      if (res.ok) {
        go(login);
        return;
      }
      const body = (await res.json()) as ApiError;
      if (body.error.kind === "session") window.location.assign("/signin");
      else setProblem(body.error.message);
    } catch {
      setProblem("Can't reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") setOpen(false);
    if (!matches.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setPicked((i) => (i + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setPicked((i) => (i <= 0 ? matches.length - 1 : i - 1));
    }
  }

  const showList = open && matches.length > 0;

  return (
    <section className="card">
      <form className="search" onSubmit={submit}>
        <label htmlFor="login-search">Find a student</label>
        <div className="search-field">
          <input
            id="login-search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setProblem("");
            }}
            onFocus={() => {
              setOpen(true);
              // Get the student list ready (once a day on the server) before the first letters are typed.
              if (!warmed.current) {
                warmed.current = true;
                fetch("/api/search").catch(() => {});
              }
            }}
            onBlur={() => setOpen(false)}
            onKeyDown={onKey}
            placeholder="Login or name"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            role="combobox"
            aria-expanded={showList}
            aria-controls="login-matches"
            aria-autocomplete="list"
          />
          {showList && (
            <ul id="login-matches" className="matches" role="listbox">
              {matches.map((m, i) => (
                <li
                  key={m.login}
                  role="option"
                  aria-selected={i === picked}
                  className={i === picked ? "on" : undefined}
                  // mousedown, not click: it fires before the input loses focus and closes the list
                  onMouseDown={(e) => {
                    e.preventDefault();
                    go(m.login);
                  }}
                  onMouseEnter={() => setPicked(i)}
                >
                  <span>{m.login}</span>
                  <span className="muted">{m.fullName}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Searching…" : "Search"}
        </button>
      </form>
      {problem && <p className="error">{problem}</p>}
    </section>
  );
}
