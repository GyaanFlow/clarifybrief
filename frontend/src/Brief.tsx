import { type ReactNode, useState } from "react";
import { downloadWord } from "./download";
import { type Draft, addedPoint, briefText, checklistText, edited, sections } from "./draft";
import { CATEGORY_NAME, type Kind, type Point } from "./types";
import { Badge, CopyButton } from "./ui";

interface Props {
  draft: Draft;
  setPoints: (p: Point[]) => void;
  setTicked: (t: string[]) => void;
  remove: (p: Point) => void;
  undoBar: ReactNode;
  say: (s: string) => void;
}

export function Brief({ draft, setPoints, setTicked, remove, undoBar, say }: Props) {
  const { points, ticked } = draft;
  const [word, setWord] = useState<"" | "busy" | "failed">("");
  const s = sections(points);
  async function saveWord() {
    setWord("busy");
    try {
      await downloadWord(draft);
      setWord("");
      say("Word file downloaded");
    } catch {
      setWord("failed");
    }
  }
  const change = (p: Point, statement: string) => setPoints(points.map((x) => (x.id === p.id ? edited(p, statement) : x)));
  const add = (kind: Kind) => (statement: string) => setPoints([...points, addedPoint(statement, kind)]);
  const row = (p: Point) => <Row key={p.id} point={p} change={change} remove={remove} />;

  return (
    <section aria-labelledby="brief-title" className="mx-auto max-w-3xl">
      <h1 id="brief-title" className="text-3xl font-bold">Project brief</h1>
      <p className="mt-2 text-soft">
        Anything you change is marked “Added by you”, so it is never mistaken for the client's words.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <CopyButton text={briefText(points)} say={say}>Copy brief</CopyButton>
        <CopyButton text={checklistText(points, ticked)} say={say}>Copy checklist</CopyButton>
        <button className="btn-plain" onClick={() => window.print()}>Print or save as PDF</button>
        <button className="btn-plain" onClick={saveWord} disabled={word === "busy"}>{word === "busy" ? "Making the file…" : "Download Word file"}</button>
      </div>
      {word === "failed" && <p role="alert" className="mt-2 font-semibold text-gap">The Word file could not be made. Try again, or copy the brief instead.</p>}

      {undoBar}
      <Group title="Goal" empty="The goal is to be confirmed.">{s.goal.map(row)}</Group>
      <Group title="Deliverables checklist" empty="Nothing is confirmed yet." add={add("deliverable")}>
        {s.deliverables.map((p) => (
          <Row key={p.id} point={p} change={change} remove={remove}
            tick={{ on: ticked.includes(p.id), set: (on) => setTicked(on ? [...ticked, p.id] : ticked.filter((x) => x !== p.id)) }} />
        ))}
      </Group>
      <Group title="Agreed details" empty="Nothing is confirmed yet." add={add("detail")}>{s.details.map(row)}</Group>
      <Group title="From the client" empty="Nothing is confirmed yet." add={add("client_task")}>{s.client.map(row)}</Group>
      <Group title="Not included" empty="The client did not rule anything out." add={add("exclusion")}>{s.excluded.map(row)}</Group>
      <Group title="To be confirmed" empty="Nothing is open.">{s.open.map(row)}</Group>
    </section>
  );
}

function Group({ title, empty, add, children }: { title: string; empty: string; add?: (s: string) => void; children: ReactNode[] }) {
  const [text, setText] = useState("");
  return (
    <section className="mt-8">
      <h2 className="border-b border-line pb-1 text-xl font-bold">{title}</h2>
      {children.length ? <ul className="divide-y divide-line">{children}</ul> : <p className="py-3 text-soft">{empty}</p>}
      {add && (
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { add(text.trim()); setText(""); } }}>
          <input className="field py-2" value={text} maxLength={500} onChange={(e) => setText(e.target.value)}
            aria-label={`Add to ${title}`} placeholder="Add your own line" />
          <button className="btn-plain" disabled={!text.trim()}>Add</button>
        </form>
      )}
    </section>
  );
}

interface RowProps {
  point: Point;
  change: (p: Point, s: string) => void;
  remove: (p: Point) => void;
  tick?: { on: boolean; set: (on: boolean) => void };
}

function Row({ point, change, remove, tick }: RowProps) {
  const open = point.label !== "confirmed";
  const [text, setText] = useState<string | null>(null);
  if (text !== null) {
    const done = () => { if (text.trim() && text.trim() !== point.statement) change(point, text.trim()); setText(null); };
    return (
      <li className="py-3">
        <form onSubmit={(e) => { e.preventDefault(); done(); }} className="flex flex-wrap gap-2">
          <input autoFocus className="field min-w-0 flex-1 basis-60 py-2" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setText(null)} aria-label={`Edit: ${point.statement}`}
            placeholder={open ? `${CATEGORY_NAME[point.category]}: type what was agreed` : ""} />
          <button className="btn-main">Save</button>
          <button type="button" className="btn-plain" onClick={() => setText(null)}>Cancel</button>
        </form>
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      {tick && (
        <input type="checkbox" className="size-6 accent-ink" checked={tick.on} onChange={(e) => tick.set(e.target.checked)}
          aria-label={`Done: ${point.statement}`} />
      )}
      <div className="min-w-0 flex-1 basis-56">
        <p className={`break-words ${tick?.on ? "line-through" : ""}`}>
          {open ? <><strong>{CATEGORY_NAME[point.category]}:</strong> to be confirmed</> : point.statement}
        </p>
        {open && <p className="text-sm break-words text-soft">{point.statement}</p>}
        {point.quote && <p className="text-sm break-words"><span className="quote">“{point.quote}”</span></p>}
      </div>
      <Badge point={point} />
      <div>
        <button className="btn-text" onClick={() => setText(open ? "" : point.statement)}
          aria-label={`${open ? "Fill in" : "Edit"}: ${point.statement}`}>{open ? "Fill in" : "Edit"}</button>
        <button id={`remove-${point.id}`} className="btn-text" onClick={() => remove(point)} aria-label={`Remove: ${point.statement}`}>Remove</button>
      </div>
    </li>
  );
}
