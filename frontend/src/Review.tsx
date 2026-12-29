import { type CSSProperties, type ReactNode, useMemo, useState } from "react";
import type { Draft } from "./draft";
import { CATEGORY_NAME, type Point, type Span } from "./types";
import { AiWork, Badge, Quote } from "./ui";

const LABELS = [["confirmed", "Confirmed", "bg-ok"], ["unclear", "Unclear", "bg-ask"], ["missing", "Missing", "bg-gap"]] as const;

type PlaceWords = (words: string, span: Span, action: "add" | "ask" | "ignore") => void;
interface Props {
  draft: Draft;
  selected: string | null;
  select: (id: string | null) => void;
  go: (s: Draft["step"]) => void;
  placeWords: PlaceWords;
  undoBar: ReactNode;
}

/** Splits the message where quotes start and end. The server counts whole characters, so an emoji counts as one. */
function pieces(message: string, points: Point[]) {
  const chars = Array.from(message);
  const quoted = points.filter((p) => p.source === "request" && p.spans.length);
  const cuts = new Set([0, chars.length]);
  for (const p of quoted) for (const s of p.spans) cuts.add(s.start).add(s.end);
  const edges = [...cuts].sort((a, b) => a - b);
  return edges.slice(0, -1).map((start, i) => {
    const end = edges[i + 1];
    const inside = quoted.filter((p) => p.spans.some((s) => s.start <= start && end <= s.end));
    // The shortest quote is the most exact, so a click selects that one.
    inside.sort((a, b) => a.spans[0].end - a.spans[0].start - (b.spans[0].end - b.spans[0].start));
    return { text: chars.slice(start, end).join(""), ids: inside.map((p) => p.id), unclear: inside[0]?.label === "unclear" };
  });
}

export function Review({ draft, selected, select, go, placeWords, undoBar }: Props) {
  const { analysis, message, points } = draft;
  const parts = useMemo(() => pieces(message, points), [message, points]);
  const [only, setOnly] = useState<Point["label"] | null>(null);
  if (!analysis) return null;
  const count = (label: Point["label"]) => points.filter((p) => p.label === label && p.source !== "added_by_you").length;

  // Counted again each time, because a label can lose its last point while it is chosen.
  const filter = only && count(only) ? only : null;
  const visible = filter ? points.filter((p) => p.label === filter && p.source !== "added_by_you") : points;

  function show(id: string) {
    setOnly(null); // The point may be hidden by the filter.
    select(id);
    requestAnimationFrame(() => document.getElementById(`point-${id}`)?.scrollIntoView({ block: "nearest" }));
  }

  return (
    <section aria-labelledby="review-title">
      <h1 id="review-title" className="title">What your client said, and did not say</h1>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-soft" aria-label="Check results">
        <li><strong className="text-ink">{analysis.quotes_found}</strong> quotes found in the message</li>
        <li>
          <strong className="text-ink">{analysis.rejected}</strong> {analysis.rejected === 1 ? "suggestion" : "suggestions"} rejected
          {analysis.rejected > 0 && ": no matching words"}
        </li>
        <li>Draft only. Check it before you send it.</li>
      </ul>
      {!analysis.meaning_checked && (
        <p className="mt-3 rounded-lg bg-ask-bg p-3 text-ask">
          The second check, which tests whether each quote really proves its point, did not finish. Read the quotes with extra care.
        </p>
      )}
      <div className="mt-6 grid gap-x-8 gap-y-8 md:grid-cols-[5fr_6fr] lg:gap-x-12">
        <div className="min-w-0">
          <div className="card p-5 md:sticky md:top-20 lg:p-7">
            <h2 className="text-xl font-bold">{draft.me ? "Conversation" : "Client's message"}</h2>
            {draft.me && <p className="mt-1 text-sm text-soft">{draft.me.length ? `You are ${draft.me.join(", ")}. ` : ""}Only the client's words can be proof.</p>}
            <p className="mt-1 text-sm text-soft">Highlighted words are proof for a point. A wavy line means unclear. Select one to see why.</p>
            <p className="words -mx-1 mt-4 max-h-[60vh] overflow-auto px-1 text-xl leading-[1.75] break-words whitespace-pre-wrap">
              {parts.map((part, i) =>
                part.ids.length ? (
                  // Not a <button>, because its text cannot continue on the next line.
                  <span
                    key={i} style={{ "--i": i } as CSSProperties} role="button" tabIndex={0} onClick={() => show(part.ids[0])}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(part.ids[0]); } }}
                    aria-pressed={part.ids.includes(selected ?? "")}
                    className={`quote cursor-pointer ${part.unclear ? "quote-unclear" : ""} ${part.ids.includes(selected ?? "") ? "quote-on" : ""}`}
                  >
                    {part.text}
                  </span>
                ) : (
                  <span key={i}>{part.text}</span>
                ),
              )}
            </p>
          </div>
        </div>
        <div className="min-w-0">
          <h2 className="text-xl font-bold">What we found</h2>
          <div role="group" aria-label="Show points by label" className="mt-3 grid grid-cols-3 gap-2">
            {LABELS.map(([label, name, colour]) => (
              <button key={label} disabled={!count(label)} aria-pressed={filter === label} onClick={() => setOnly(filter === label ? null : label)}
                className={`min-w-0 rounded-xl px-2.5 pt-2 pb-3 text-left sm:px-3 transition-colors ${filter === label ? "bg-ink text-white" : "bg-card shadow-sheet enabled:hover:bg-ink enabled:hover:text-white"}`}>
                <span className="block text-3xl leading-tight font-bold tabular-nums">{count(label)}</span>{" "}
                <span className="flex items-center gap-1.5 text-sm font-semibold"><span aria-hidden="true" className={`hidden size-2.5 shrink-0 rounded-full min-[360px]:block ${colour}`} />{name}</span>
              </button>
            ))}
          </div>
          <div aria-hidden="true" className="meter grow mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full">
            {LABELS.map(([label, , colour]) => <span key={label} className={colour} style={{ flexGrow: count(label) }} />)}
          </div>
          {filter && (
            <p className="mt-2 flex flex-wrap items-center gap-x-1 text-sm">
              Showing {visible.length} of {points.length} points.
              <button className="btn-text" onClick={() => setOnly(null)}>Show all</button>
            </p>
          )}
          <ul className="card mt-4 divide-y divide-line">
            {visible.map((p, i) => (
              <li key={p.id} id={`point-${p.id}`} className="point" style={{ "--i": Math.min(i, 10) } as CSSProperties}>
                <button
                  onClick={() => select(selected === p.id ? null : p.id)} aria-pressed={selected === p.id}
                  className={`w-full rounded-xl px-4 py-3.5 text-left transition-colors sm:px-5 ${selected === p.id ? "ring-2 ring-ink" : "hover:bg-paper/60"}`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span>
                      <span className="block text-sm text-soft">
                        {CATEGORY_NAME[p.category]}{p.kind === "exclusion" && ", not included"}
                        {p.kind === "client_task" && ", from the client"}
                        {p.source === "reply" && ", from the reply"}
                      </span>
                      <span className="block text-lg leading-snug font-semibold break-words">{p.statement}</span>
                    </span>
                    <Badge point={p} />
                  </span>
                  {p.quote && (
                    <span className="mt-1.5 block break-words">
                      <span className="sr-only">Client's words: </span><Quote of={p} />
                      {p.said_by && <span className="block text-sm text-soft">{p.said_by}{p.said_at && `, ${p.said_at}`}</span>}
                    </span>
                  )}
                  {(p.earlier ?? []).length > 0 && (
                    <span className="mt-1 block text-sm break-words">Changed by a later message. Earlier: {p.earlier!.map((e) => `“${e}”`).join(", ")}</span>
                  )}
                  {selected === p.id && p.label === "confirmed" && p.source === "request" && (
                    <WhyConfirmed point={p} meaningChecked={analysis.meaning_checked} />
                  )}
                  {p.label === "missing" && <span className="mt-1 block text-sm">To be confirmed</span>}
                  {p.label === "unclear" && p.reason && <span className="mt-1 block text-sm text-ask">{p.reason}</span>}
                </button>
              </li>
            ))}
          </ul>
          {undoBar}
          {(analysis.unused ?? []).length > 0 && <Unused message={message} spans={draft.unused} background={analysis.background ?? []} use={placeWords} />}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button className="btn-main" onClick={() => go("Brief")}>Edit the brief</button>
            <button className="btn-plain" onClick={() => go("Questions")}>See questions ({draft.questions.length})</button>
          </div>
          <div className="mt-5"><AiWork calls={analysis.ai_calls} /></div>
        </div>
      </div>
    </section>
  );
}

/** Confirmed means that every rule in rules.py passed, so this list is always true for such a point. */
function WhyConfirmed({ point, meaningChecked }: { point: Point; meaningChecked: boolean }) {
  const passed = [
    "These words are in the message",
    ...(/\d/.test(point.statement) ? ["The numbers and dates match these words"] : []),
    "No vague or doubtful word changes the meaning",
    ...(meaningChecked ? ["A second AI check read the whole message and agreed"] : []),
  ];
  return (
    <span className="rise mt-2 block border-t border-line pt-2 text-sm">
      <span className="block font-semibold">Why it is Confirmed</span>
      {passed.map((x) => <span key={x} className="block"><span aria-hidden="true" className="text-ok">✓ </span>{x}</span>)}
    </span>
  );
}

function Unused({ message, spans, background, use }: { message: string; spans: Span[]; background: Span[]; use: PlaceWords }) {
  const [all, setAll] = useState(false);
  const chars = Array.from(message);
  return (
    <section className="mt-8" aria-labelledby="unused-title">
      <h2 id="unused-title" tabIndex={-1} className="text-xl font-bold outline-none">Not used yet</h2>
      <p className="mt-1 text-sm text-soft">
        {spans.length ? "These words are in the message, but in no point. Some of this may be small talk." : "You have dealt with every leftover word."}
      </p>
      <ul className="card mt-3 divide-y divide-line">
        {(all ? spans : spans.slice(0, 5)).map((s) => {
          const words = chars.slice(s.start, s.end).join("").replace(/\s+/g, " ");
          return (
            <li key={s.start} className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-1.5 sm:px-5">
              <span className="min-w-0 py-2 break-words"><span className="quote">“{words}”</span>
                {background.some((b) => b.start === s.start) && <span className="mt-1 block text-sm text-soft">Read as background, not as a request</span>}
              </span>
              <span className="-mx-2 flex flex-wrap text-sm">
                <button className="btn-text" onClick={() => use(words, s, "add")} aria-label={`Add to brief: ${words}`}>Add to brief</button>
                <button className="btn-text" onClick={() => use(words, s, "ask")} aria-label={`Ask about it: ${words}`}>Ask about it</button>
                <button id={`ignore-${s.start}`} className="btn-text" onClick={() => use(words, s, "ignore")} aria-label={`Ignore: ${words}`}>Ignore</button>
              </span>
            </li>
          );
        })}
      </ul>
      {spans.length > 5 && (
        <button className="btn-text mt-1" onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Show fewer" : `Show more (${spans.length - 5})`}</button>
      )}
    </section>
  );
}
