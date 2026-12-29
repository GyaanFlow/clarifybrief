import { type ReactNode, useEffect, useState } from "react";
import type { ApiError } from "./api";
import { type Draft, questionsText, splitQuestions } from "./draft";
import { MAX_QUESTIONS, makeLink } from "./link";
import type { BuilderTest, Question } from "./types";
import { PlansLoading, PlansPicture, Tick, Working } from "./Loading";
import { AiWork, CopyButton, ErrorBox } from "./ui";

interface Props {
  draft: Draft;
  busy: boolean;
  error: ApiError | null;
  run: () => void;
  show: (what: Partial<Pick<Draft, "showAll" | "showExtras">>) => void;
  remove: (q: Question) => void;
  undoBar: ReactNode;
  setSent: (q: Question[]) => void;
  go: (s: Draft["step"]) => void;
  say: (s: string) => void;
}

export function Questions({ draft, busy, error, run, show, remove, undoBar, setSent, go, say }: Props) {
  const { questions, showAll, showExtras, builder } = draft;
  const { main, extras, shown } = splitQuestions(draft);
  const linked = shown.slice(0, MAX_QUESTIONS);
  const [link, setLink] = useState<string | null>(null);
  const wanted = JSON.stringify(linked);
  // Made in advance, because some browsers allow copying only at the moment of the click.
  useEffect(() => {
    let current = true;
    setLink(null);
    makeLink(JSON.parse(wanted), location.origin + location.pathname).catch(() => null).then((l) => current && setLink(l));
    return () => { current = false; };
  }, [wanted]);
  return (
    <section aria-labelledby="questions-title">
      <h1 id="questions-title" className="title">Questions for your client</h1>
      <p className="mt-3 text-soft">Most important first. Remove any that you do not want to send.</p>
      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-10">
        <div className="min-w-0">
          {questions.length === 0 && <div className="card flex items-center gap-4 p-5"><Tick /><p className="text-lg font-semibold">There are no open questions.</p></div>}
          {undoBar}
          <ol className="card divide-y divide-line empty:hidden">
            {shown.map((q, i) => (
              <li key={q.id} className="p-4 sm:px-6 sm:py-5">
                <div className="flex items-start justify-between gap-3">
                  <p className="flex min-w-0 gap-3 text-lg leading-snug font-semibold"><span className="min-w-5 tabular-nums">{i + 1}.</span><span className="min-w-0 break-words">{q.text}</span></p>
                  <button id={`remove-${q.id}`} className="btn-text -my-2 -mr-2 text-sm" onClick={() => remove(q)}
                    aria-label={`Remove question: ${q.text}`}>Remove</button>
                </div>
                {q.options.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2 pl-8">
                    {q.options.map((o, n) => (
                      <li key={o} className="rounded-md bg-paper px-2 py-1 text-sm">{String.fromCharCode(97 + n)}) {o}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 pl-8 text-sm text-soft">{q.from_builder_test && "Builder Test: "}{q.why}</p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-x-4">
            {main.length > 5 && (
              <button className="btn-text mt-2" onClick={() => show({ showAll: !showAll })} aria-expanded={showAll}>
                {showAll ? "Show only the first five" : `More questions (${main.length - 5})`}
              </button>
            )}
            {extras.length > 0 && (
              <button className="btn-text mt-2" onClick={() => show({ showExtras: !showExtras })} aria-expanded={showExtras}>
                {showExtras ? "Hide optional extras" : `Optional extras (${extras.length})`}
              </button>
            )}
          </div>
          {questions.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-3">
              <CopyButton text={questionsText(shown)} say={say} copied={() => setSent(shown)}>Copy {shown.length} {shown.length === 1 ? "question" : "questions"}</CopyButton>
              {link && <CopyButton text={link} say={say} copied={() => setSent(linked)} plain>Copy answer link</CopyButton>}
              <button className="btn-plain" onClick={() => go("Reply")}>I have the client's reply</button>
              {link && (
                <p className="text-sm text-soft">
                  With the answer link, your client can tap the answers on a phone, without signing in.
                  {linked.length < shown.length && ` It holds the first ${MAX_QUESTIONS} questions.`} Anyone with the link can read
                  the questions, including your client's words in them.
                </p>
              )}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="card @container p-5 lg:sticky lg:top-20 lg:p-7">
            <h2 className="text-xl font-bold">Builder Test</h2>
            <p className="mt-1">
              If three builders read this message, would they plan the same project? Claude plans the smallest, a typical
              and the fullest version. Our code compares them and turns the differences into questions.
            </p>
            <div className="mt-4 space-y-4">
              {busy ? <><Working steps={["Planning three versions of this project", "Comparing the plans", "Still working"]} /><PlansLoading /></>
                : error ? <ErrorBox error={error} retry={run} />
                : builder ? <div className="rise space-y-4"><Plans builder={builder} /></div>
                : <PlansPicture />}
              {!busy && !error && <button className={builder ? "btn-plain" : "btn-main"} onClick={run}>{builder ? "Run it again" : "Run the Builder Test"}</button>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Plans({ builder }: { builder: BuilderTest }) {
  const [all, setAll] = useState(false);
  const first = builder.differences.filter((d) => d.result === "Ask first");
  const rows = all || !first.length ? builder.differences : first;
  const look: Record<string, string> = { "Ask first": "bg-gap-bg text-gap font-semibold", "Ask later": "bg-ask-bg text-ask font-semibold" };
  return (
    <>
      <p className="rounded-lg bg-ask-bg p-3 font-semibold text-ask">These are examples, not the client's words. Nothing here enters the brief.</p>
      <dl className="divide-y divide-line">
        {builder.plans.map((p) => (
          <div key={p.size} className="grid gap-x-5 gap-y-1.5 py-3 @lg:grid-cols-[8.5rem_1fr] @lg:grid-rows-[auto_1fr]">
            <dt className="font-semibold first-letter:uppercase">{p.size} plan</dt>
            {/* One block for each thing that this plan would build. */}
            <dd className="flex items-start gap-1 text-sm text-soft">
              <span aria-hidden="true" className="flex flex-wrap gap-0.5">{p.decisions.map((d) => <span key={d} className="h-3.5 w-2 rounded-[2px] bg-ink" />)}</span>
              <span className="shrink-0 pl-1">{p.decisions.length} {p.decisions.length === 1 ? "item" : "items"}</span>
            </dd>
            <dd className="text-sm @lg:col-start-2 @lg:row-span-2 @lg:row-start-1">{p.summary}</dd>
          </div>
        ))}
      </dl>
      {builder.differences.length === 0 ? <p>The three plans have no items to compare.</p> : (
        <>
        <ul className="space-y-3 @lg:hidden" aria-label="Plan comparison">
          {rows.map((d) => (
            <li key={d.key} className="rounded-lg bg-paper p-3">
              <p className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{d.label}</span>
                <span className={`rounded px-1.5 py-0.5 text-sm ${look[d.result] ?? ""}`}>{d.result}</span>
              </p>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                {([["Smallest", d.smallest], ["Typical", d.typical], ["Fullest", d.fullest]] as const).map(([size, value]) => (
                  <div key={size}><dt className="text-soft">{size}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto @lg:block" tabIndex={0} role="region" aria-label="Plan comparison">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-ink">
                {["Item", "Smallest", "Typical", "Fullest", "Result"].map((h) => <th key={h} scope="col" className="p-2">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.key} className="border-b border-line">
                  <th scope="row" className="p-2 font-semibold">{d.label}</th>
                  <td className="p-2">{d.smallest}</td><td className="p-2">{d.typical}</td><td className="p-2">{d.fullest}</td>
                  <td className="p-2"><span className={`inline-block rounded px-1.5 py-0.5 ${look[d.result] ?? ""}`}>{d.result}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {first.length > 0 && first.length < builder.differences.length && (
          <button className="btn-text" onClick={() => setAll(!all)} aria-expanded={all}>
            {all ? "Show only what to ask first" : `Compare all ${builder.differences.length} items`}
          </button>
        )}
        </>
      )}
      <AiWork calls={builder.ai_calls} />
    </>
  );
}
