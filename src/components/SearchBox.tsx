"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { messageFor } from "@/lib/messages";
import { cleanLogin } from "@/lib/profile";
import type { ApiError } from "@/lib/types";

/** Type any 42 login to open that student's profile. */
export function SearchBox() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    const login = cleanLogin(text);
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
        router.push(`/u/${login}`);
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

  return (
    <section className="card">
      <form className="search" onSubmit={submit}>
        <label htmlFor="login-search">Find a student</label>
        <input
          id="login-search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="42 login, e.g. johiew"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Searching…" : "Search"}
        </button>
      </form>
      {problem && <p className="error">{problem}</p>}
    </section>
  );
}
