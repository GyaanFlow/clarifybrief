import type { ApiError } from "./api";
import { type Draft, questionsText } from "./draft";
import type { BuilderTest, Question } from "./types";
import { AiWork, CopyButton, ErrorBox, Working } from "./ui";

interface Props {
  draft: Draft;
  busy: boolean;
  error: ApiError | null;
  run: () => void;
  setShowAll: (on: boolean) => void;
  setQuestions: (q: Question[]) => void;
  setSent: (q: Question[]) => void;
  go: (s: Draft["step"]) => void;
  say: (s: string) => void;
}

export function Questions({ draft, busy, error, run, setShowAll, setQuestions, setSent, go, say }: Props) {
  const { questions, showAll, builder } = draft;
  const shown = showAll ? questions : questions.slice(0, 5);
  return (
    <section aria-labelledby="questions-title">
      <h1 id="questions-title" className="text-3xl font-bold">Questions for your client</h1>
      <p className="mt-2 text-soft">Most important first. Remove any that you do not want to send.</p>
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div className="min-w-0">
          {questions.length === 0 && <p className="card p-4">There are no open questions.</p>}
          <ol className="space-y-3">
            {shown.map((q, i) => (
              <li key={q.id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold break-words">{i + 1}. {q.text}</p>
                  <button className="btn-text -my-2" onClick={() => setQuestions(questions.filter((x) => x.id !== q.id))}
                    aria-label={`Remove question: ${q.text}`}>Remove</button>
                </div>
                {q.options.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {q.options.map((o, n) => (
                      <li key={o} className="rounded-md border border-line bg-white px-2 py-1 text-sm">{String.fromCharCode(97 + n)}) {o}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-sm text-soft">{q.from_builder_test && "Builder Test: "}{q.why}</p>
              </li>
            ))}
          </ol>
          {questions.length > 5 && (
            <button className="btn-text mt-2" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
              {showAll ? "Show only the first five" : `More questions (${questions.length - 5})`}
            </button>
          )}
          {questions.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-3">
              <CopyButton text={questionsText(shown)} say={say} copied={() => setSent(shown)}>Copy {shown.length} {shown.length === 1 ? "question" : "questions"}</CopyButton>
              <button className="btn-plain" onClick={() => go("Reply")}>I have the client's reply</button>
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="card p-5">
            <h2 className="text-xl font-bold">Builder Test</h2>
            <p className="mt-1">
              If three builders read this message, would they plan the same project? Claude plans the smallest, a typical
              and the fullest version. Our code compares them and turns the differences into questions.
            </p>
            <div className="mt-4 space-y-4">
              {busy ? <Working steps={["Planning three versions of this project", "Comparing the plans", "Still working"]} />
                : error ? <ErrorBox error={error} retry={run} />
                : builder ? <Plans builder={builder} />
                : null}
              {!busy && !error && <button className={builder ? "btn-plain" : "btn-main"} onClick={run}>{builder ? "Run it again" : "Run the Builder Test"}</button>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Plans({ builder }: { builder: BuilderTest }) {
  const look: Record<string, string> = { "Ask first": "bg-gap-bg text-gap font-semibold", "Ask later": "bg-ask-bg text-ask font-semibold" };
  return (
    <>
      <p className="rounded-lg bg-ask-bg p-3 font-semibold text-ask">These are examples, not the client's words. Nothing here enters the brief.</p>
      <dl className="space-y-2">
        {builder.plans.map((p) => (
          <div key={p.size}>
            <dt className="font-semibold capitalize">{p.size} plan</dt>
            <dd className="text-sm">{p.summary}</dd>
          </div>
        ))}
      </dl>
      {builder.differences.length === 0 ? <p>The three plans have no items to compare.</p> : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Plan comparison">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-ink">
                {["Item", "Smallest", "Typical", "Fullest", "Result"].map((h) => <th key={h} scope="col" className="p-2">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {builder.differences.map((d) => (
                <tr key={d.key} className="border-b border-line">
                  <th scope="row" className="p-2 font-semibold">{d.label}</th>
                  <td className="p-2">{d.smallest}</td><td className="p-2">{d.typical}</td><td className="p-2">{d.fullest}</td>
                  <td className="p-2"><span className={`inline-block rounded px-1.5 py-0.5 ${look[d.result] ?? ""}`}>{d.result}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AiWork calls={builder.ai_calls} />
    </>
  );
}
