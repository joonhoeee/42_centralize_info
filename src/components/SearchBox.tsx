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
  const [waiting, setWaiting] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [slow, setSlow] = useState(false);
  const [answered, setAnswered] = useState<string | null>(null);

  // Get the student list ready on the server as soon as the page opens: the first load of the day takes about half a minute.
  useEffect(() => {
    fetch("/api/search").catch(() => {});
  }, []);

  // Ask for matches once typing pauses, so each keystroke does not cost a request.
  useEffect(() => {
    const wanted = searchText(text);
    if (!wanted) {
      setMatches([]);
      setWaiting(false);
      return;
    }
    let current = true;
    let slowTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(async () => {
      setWaiting(true);
      slowTimer = setTimeout(() => current && setSlow(true), 1500);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(wanted)}`);
        if (!res.ok || !current) return;
        setMatches(((await res.json()) as Envelope<Suggestion[]>).data);
        setAnswered(wanted);
        setPicked(-1);
        setOpen(true);
      } catch {
        // No suggestions is fine: Search still works.
      } finally {
        clearTimeout(slowTimer);
        if (current) {
          setWaiting(false);
          setSlow(false);
        }
      }
    }, TYPING_PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
      clearTimeout(slowTimer);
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

  const typed = searchText(text);

  // "/" anywhere on the page jumps to the box, unless you are already typing somewhere.
  useEffect(() => {
    function onSlash(e: KeyboardEvent) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener("keydown", onSlash);
    return () => window.removeEventListener("keydown", onSlash);
  }, []);

  // When the arrow keys move past the visible rows, keep the chosen row in view.
  useEffect(() => {
    listRef.current?.querySelector("li.on")?.scrollIntoView({ block: "nearest" });
  }, [picked]);
  const showList = open && matches.length > 0;
  // Say something while waiting, and when nothing matches, so the box never just sits there.
  const note =
    !open || showList || !typed
      ? ""
      : slow
        ? "Loading the student list… the first search of the day takes about half a minute."
        : !waiting && answered === typed
          ? "No 42KL student matches that."
          : "";

  return (
    <form className="search" role="search" onSubmit={submit}>
        <label htmlFor="login-search" className="sr-only">
          Find a student
        </label>
        <div className="search-field">
          <input
            ref={inputRef}
            id="login-search"
            type="search"
            enterKeyHint="search"
            aria-busy={busy}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setProblem("");
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKey}
            placeholder="Find a student by login or name"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            role="combobox"
            aria-expanded={showList}
            aria-controls="login-matches"
            aria-autocomplete="list"
          />
          {problem ? (
            <div className="matches note error" role="alert">
              {problem}
            </div>
          ) : (
            note && <div className="matches muted note">{note}</div>
          )}
          {showList && (
            <ul id="login-matches" className="matches" role="listbox" ref={listRef}>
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
        {/* Enter searches; the button is for those who look for one, and says when a search is running. */}
        <button className="search-go" type="submit" disabled={busy} aria-label="Search">
          {busy ? "…" : "↵"}
        </button>
      </form>
  );
}
