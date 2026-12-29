// All saved drafts, so that work on one client can wait while another one goes on.
import { useState } from "react";
import type { Draft } from "./draft";
import { type Project, isBlank, nameOf, projects, stateOf } from "./projects";

interface Props {
  open: Draft;
  busy: boolean;
  rename: (name: string) => void;
  resume: () => void;
  start: () => boolean; // False when the browser could not save the open draft.
  change: (to: Project) => boolean;
  remove: (id: string, name: string) => boolean;
}

const day = (at: string) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Drafts({ open, busy, rename, resume, start, change, remove }: Props) {
  const [all, setAll] = useState(projects);
  const [full, setFull] = useState(false);
  const others = all.filter((p) => p.id !== open.id);
  const blank = isBlank(open);
  const wait = "Wait until the AI has finished. Then you can change to another draft.";
  return (
    <section aria-labelledby="page-title" className="max-w-3xl">
      <h1 id="page-title" tabIndex={-1} className="title outline-none">Your drafts</h1>
      <p className="mt-3 max-w-2xl text-lg text-soft">One draft for each client. While one client thinks about your questions, work on another. Drafts are saved only in this browser.</p>
      {busy && <p role="status" className="mt-4 rounded-lg bg-ask-bg p-3 text-ask">{wait}</p>}
      {full && <p role="alert" className="mt-4 rounded-lg bg-gap-bg p-3 font-semibold text-gap">Your browser could not save this draft, so it stays open. Delete an old draft, or allow this site to store data.</p>}
      <div className="card mt-6 p-4 sm:p-6">
        <h2 className="text-xl font-bold">Open now</h2>
        {blank ? <p className="mt-2 text-soft">An empty draft. Paste a client's message to begin.</p> : (
          <>
            <label className="mt-3 grid gap-1 font-semibold">Name
              <input className="field py-2 font-normal" value={open.name} maxLength={60} placeholder={nameOf(open)} onChange={(e) => rename(e.target.value)} />
              <span className="text-sm font-normal text-soft">Also used to name the Word file.</span>
            </label>
            <p className="mt-2 text-soft">{stateOf(open)}</p>
          </>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn-main" onClick={resume}>{blank ? "Paste a message" : "Continue"}</button>
          {!blank && <button className="btn-plain" disabled={busy} onClick={() => setFull(!start())}>Save and start a new draft</button>}
          {!blank && <button className="btn-text" disabled={busy} onClick={() => { if (remove(open.id, nameOf(open))) setAll(projects()); }}>Delete this draft</button>}
        </div>
      </div>
      <h2 className="mt-8 text-xl font-bold">Saved drafts</h2>
      {others.length === 0 ? <p className="mt-2 text-soft">No other drafts yet. “Save and start a new draft” keeps the open one here.</p> : (
        <ul className="card mt-3 divide-y divide-line" aria-label="Saved drafts">
          {others.map((p) => {
            const name = nameOf(p.draft);
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-6">
                <div className="min-w-0 flex-[1_1_14rem]">
                  <p className="text-lg leading-snug font-semibold break-words">{name}</p>
                  <p className="text-sm text-soft">{stateOf(p.draft)}</p>
                  <p className="text-sm text-soft">Changed {day(p.at)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button className="btn-plain" disabled={busy} aria-label={`Open: ${name}`} onClick={() => setFull(!change(p))}>Open</button>
                  <button className="btn-text" aria-label={`Delete: ${name}`} onClick={() => {
                    if (remove(p.id, name)) { setAll(projects()); document.getElementById("page-title")?.focus(); }
                  }}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
