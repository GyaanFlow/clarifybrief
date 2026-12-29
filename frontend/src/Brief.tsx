import { type ReactNode, useState } from "react";
import { downloadWord } from "./download";
import { type Change, type Draft, addedPoint, briefText, checklistText, confirmText, edited, readiness, sections, subject } from "./draft";
import { CATEGORY_NAME, type Kind, type Point } from "./types";
import { Badge, CopyButton, Quote } from "./ui";

/** Text that is not saved yet. Null means that it is finished. */
export type Type = (key: string, text: string | null) => void;

interface Props {
  draft: Draft;
  setPoints: (p: Point[]) => void;
  setTicked: (t: string[]) => void;
  remove: (p: Point) => void;
  type: Type;
  undoBar: ReactNode;
  say: (s: string) => void;
}

export function Brief({ draft, setPoints, setTicked, remove, type, undoBar, say }: Props) {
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
  const typed = (key: string) => ({ typed: draft.typing[key] ?? null, type: (text: string | null) => type(key, text) });
  const row = (p: Point) => <Row key={p.id} point={p} change={change} remove={remove} {...typed(`row-${p.id}`)} />;

  return (
    <section aria-labelledby="brief-title">
      <h1 id="brief-title" className="title">Project brief</h1>
      <p className="mt-3 max-w-2xl text-soft">
        Anything you change is marked “Added by you”, so it is never mistaken for the client's words.
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_21rem] lg:gap-8">
      <div className="grid min-w-0 gap-6 md:grid-cols-2 lg:sticky lg:top-20 lg:order-last lg:grid-cols-1">
        <div className="card grid grid-cols-2 content-start gap-2 p-4 sm:p-5">
          <span className="col-span-2 grid"><CopyButton text={briefText(points)} say={say}>Copy brief</CopyButton></span>
          <span className="grid"><CopyButton text={checklistText(points, ticked)} say={say} plain>Copy checklist</CopyButton></span>
          <span className="grid"><CopyButton text={confirmText(points)} say={say} plain>Copy message to confirm</CopyButton></span>
          <button className="btn-plain" onClick={() => window.print()}>Print or save as PDF</button>
          <button className="btn-plain" onClick={saveWord} disabled={word === "busy"}>{word === "busy" ? "Making the file…" : "Download Word file"}</button>
          {word === "failed" && <p role="alert" className="col-span-2 font-semibold text-gap">The Word file could not be made. Try again, or copy the brief instead.</p>}
        </div>
        <Ready points={points} first={draft.analysis?.points ?? []} />
      </div>
      <div className="card min-w-0 px-4 pt-1 pb-6 sm:px-8 sm:pb-8">
      {undoBar}
      <Group title="Goal" empty="The goal is to be confirmed.">{s.goal.map(row)}</Group>
      <Group title="Deliverables checklist" empty="Nothing is confirmed yet." add={add("deliverable")} {...typed("add-deliverable")}>
        {s.deliverables.map((p) => (
          <Row key={p.id} point={p} change={change} remove={remove} {...typed(`row-${p.id}`)}
            tick={{ on: ticked.includes(p.id), set: (on) => setTicked(on ? [...ticked, p.id] : ticked.filter((x) => x !== p.id)) }} />
        ))}
      </Group>
      <Group title="Agreed details" empty="Nothing is confirmed yet." add={add("detail")} {...typed("add-detail")}>{s.details.map(row)}</Group>
      <Group title="From the client" empty="Nothing is confirmed yet." add={add("client_task")} {...typed("add-client_task")}>{s.client.map(row)}</Group>
      <Group title="Not included" empty="The client did not rule anything out." add={add("exclusion")} {...typed("add-exclusion")}>{s.excluded.map(row)}</Group>
      <Group title="To be confirmed" empty="Nothing is open.">{s.open.map(row)}</Group>
      {draft.changes.length > 0 && <Changes list={draft.changes} />}
      </div>
      </div>
    </section>
  );
}

function Ready({ points, first }: { points: Point[]; first: Point[] }) {
  const list = readiness(points);
  if (!list.length) return null;
  // Read from the first review, because the point loses these words once it is filled in.
  const screens = first.some((p) => subject(p) === "Screens");
  const clear = list.filter((x) => x.clear).length;
  return (
    <section className="card p-4 sm:p-5" aria-labelledby="ready-title">
      <h2 id="ready-title" className="text-xl font-bold">Ready to start?</h2>
      <div aria-hidden="true" className="meter grow mt-3 flex gap-1">
        {list.map((x, i) => <span key={x.category} className={`h-2 flex-1 rounded-full ${i < clear ? "bg-ok" : "bg-line"}`} />)}
      </div>
      <p className="mt-3">
        {clear === list.length ? "Every essential is clear. Ask your client to confirm the brief before you start."
          : <><strong>{clear} of {list.length}</strong> essentials are clear. Settle the others before you agree on a price or a date.</>}
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {list.map((x) => (
          <li key={x.category} className={`rounded-md px-1.5 py-0.5 text-sm font-semibold ${x.clear ? "bg-ok-bg text-ok" : "bg-ask-bg text-ask"}`}>
            <span aria-hidden="true">{x.clear ? "✓" : "?"} </span>{screens && x.category === "pages" ? "Screens" : CATEGORY_NAME[x.category]}<span className="sr-only">{x.clear ? ": clear" : ": still open"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Launch by 20 March" and "Deadline: Launch by 20 March" say the same. */
const samePoint = (a: string, b: string) => {
  const core = (s: string) => s.replace(/^[A-Z][\w ]*: /, "").toLowerCase();
  return core(a) === core(b);
};

/** Kept even when a line is edited later, because it records what the client's replies changed. */
function Changes({ list }: { list: Change[] }) {
  return (
    <section className="mt-8" aria-labelledby="changes-title">
      <h2 id="changes-title" className="border-b-2 border-ink pb-1.5 text-xl font-bold">What the client's replies changed</h2>
      <ol className="divide-y divide-line">
        {list.map((c, i) => (
          <li key={i} className="py-3 break-words">
            <span className="block text-sm text-soft">{CATEGORY_NAME[c.category]}</span>
            {c.before && samePoint(c.before, c.after) ? "Settled: " : c.before ? <><del>{c.before}</del><span className="sr-only"> changed to </span><span aria-hidden="true"> → </span></> : "New: "}
            <ins className="font-semibold no-underline">{c.after}</ins>
            {c.quote && <span className="mt-1 block text-sm"><Quote of={c} /></span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Group({ title, empty, add, typed, type, children }: { title: string; empty: string; add?: (s: string) => void; typed?: string | null; type?: (text: string | null) => void; children: ReactNode[] }) {
  const text = typed ?? "";
  const setText = (t: string) => type?.(t || null);
  return (
    <section className="mt-8">
      <h2 className="border-b-2 border-ink pb-1.5 text-xl font-bold">{title}</h2>
      {children.length ? <ul className="divide-y divide-line">{children}</ul> : <p className="py-3 text-soft">{empty}</p>}
      {add && (
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { add(text.trim()); setText(""); } }}>
          <input className="field min-w-0 py-2" value={text} maxLength={500} onChange={(e) => setText(e.target.value)}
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
  typed: string | null;
  type: (text: string | null) => void;
  tick?: { on: boolean; set: (on: boolean) => void };
}

function Row({ point, change, remove, typed: text, type: setText, tick }: RowProps) {
  const open = point.label !== "confirmed";
  const [opened, setOpened] = useState(false); // Only a line that was opened just now takes the keyboard.
  if (text !== null) {
    const done = () => { if (text.trim() && text.trim() !== point.statement) change(point, text.trim()); setText(null); };
    return (
      <li className="py-3">
        <form onSubmit={(e) => { e.preventDefault(); done(); }} className="flex flex-wrap gap-2">
          <input autoFocus={opened} className="field min-w-0 flex-1 basis-60 py-2" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setText(null)} aria-label={`Edit: ${point.statement}`}
            placeholder={open ? `${subject(point)}: type what was agreed` : ""} />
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
      <div className="min-w-0 flex-1 basis-36">
        <p className={`text-lg leading-snug break-words ${tick?.on ? "line-through" : ""}`}>
          {open ? <><strong>{subject(point)}:</strong> to be confirmed</> : point.statement}
        </p>
        {open && <p className="text-sm break-words text-soft">{point.statement}</p>}
        {point.quote && <p className="mt-1 break-words"><Quote of={point} /></p>}
      </div>
      <Badge point={point} />
      <div className="-mr-2 text-sm">
        <button className="btn-text" onClick={() => { setOpened(true); setText(open ? "" : point.statement); }}
          aria-label={`${open ? "Fill in" : "Edit"}: ${point.statement}`}>{open ? "Fill in" : "Edit"}</button>
        <button id={`remove-${point.id}`} className="btn-text" onClick={() => remove(point)} aria-label={`Remove: ${point.statement}`}>Remove</button>
      </div>
    </li>
  );
}
