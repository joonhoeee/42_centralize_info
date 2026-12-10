"use client";

import { useEffect, useRef, useState } from "react";
import { applyBackground, BACKGROUNDS, CHOICE_KEY, PHOTO_KEY, readBackground, shrinkPhoto, type BackgroundId } from "@/lib/background";

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The "Background" button in the header, and the pop-up where a student picks a background or adds their own photo. */
export function BackgroundPicker() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<BackgroundId>("plain");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  // What the page is already showing (the head script put it there before React started).
  useEffect(() => {
    const saved = readBackground(storage());
    setCurrent(saved.id);
    setPhoto(saved.photo);
  }, []);

  useEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) el.showModal();
  }, [open]);

  function choose(id: BackgroundId, withPhoto = photo) {
    setProblem("");
    applyBackground(document.documentElement, id, withPhoto);
    setCurrent(id);
    try {
      storage()?.setItem(CHOICE_KEY, id);
    } catch {
      setProblem("This browser won't keep your choice, so it lasts until you leave the page.");
    }
  }

  async function addPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setProblem("");
    try {
      const shrunk = await shrinkPhoto(file);
      try {
        storage()?.setItem(PHOTO_KEY, shrunk);
      } catch {
        setProblem("That picture is too large to keep in this browser. Try a smaller one.");
        return;
      }
      setPhoto(shrunk);
      choose("photo", shrunk);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "That picture can't be opened.");
    } finally {
      setBusy(false);
    }
  }

  function removePhoto() {
    try {
      storage()?.removeItem(PHOTO_KEY);
    } catch {
      // Nothing was kept, so nothing to remove.
    }
    setPhoto(null);
    if (current === "photo") choose("plain", null);
  }

  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}>
        Background
      </button>
      {open && (
        <dialog
          ref={dialog}
          className="details bg-picker"
          aria-labelledby="bg-picker-title"
          onClose={() => setOpen(false)}
          onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        >
          <div className="details-box">
            <div className="details-head">
              <h3 id="bg-picker-title">Background</h3>
              <button type="button" className="details-close" aria-label="Close" onClick={() => dialog.current?.close()}>
                ✕
              </button>
            </div>
            <p className="muted">Kept in this browser only. Other computers keep their own.</p>
            <div className="bg-options" role="radiogroup" aria-label="Background">
              {BACKGROUNDS.filter((b) => b.id !== "photo" || photo).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={current === b.id}
                  className="bg-option"
                  onClick={() => choose(b.id)}
                >
                  <span className="bg-swatch" data-preview={b.id} style={b.id === "photo" && photo ? { backgroundImage: `url("${photo}")` } : undefined} />
                  <span>{b.label}</span>
                </button>
              ))}
              <label className="bg-option bg-add">
                <span className="bg-swatch" aria-hidden="true">
                  {busy ? "…" : "+"}
                </span>
                <span>{photo ? "Change photo" : "Add your photo"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => {
                    void addPhoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {problem && (
              <p className="error" role="alert">
                {problem}
              </p>
            )}
            {photo && (
              <div className="details-foot">
                <button type="button" className="link" onClick={removePhoto}>
                  Remove photo
                </button>
              </div>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
