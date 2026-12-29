import type { ApiError } from "./api";
import { type Draft, MAX } from "./draft";
import { CATEGORY_NAME, type Point, type Proposal } from "./types";
import { Badge, ErrorBox, Working } from "./ui";

interface Props {
  draft: Draft;
  example: boolean;
  busy: boolean;
  error: ApiError | null;
  meaningChecked: boolean;
  setReply: (t: string) => void;
  submit: () => void;
  decide: (p: Proposal, yes: boolean) => void;
  go: (s: Draft["step"]) => void;
}

export function Reply({ draft, example, busy, error, meaningChecked, setReply, submit, decide, go }: Props) {
  const { reply, proposals } = draft;
  const over = reply.length > MAX;
  return (
    <section aria-labelledby="reply-title" className="mx-auto max-w-3xl">
      <h1 id="reply-title" className="text-3xl font-bold">Update the brief from the reply</h1>
      <p className="mt-2 text-soft">Paste what your client answered. Nothing changes until you accept it.</p>
      {draft.sent.length > 0 && (
        <details className="card mt-4 px-4 py-2">
          <summary className="min-h-6 cursor-pointer font-semibold">Questions you sent ({draft.sent.length})</summary>
          <ol className="mt-2 space-y-1">{draft.sent.map((q, i) => <li key={q.id} className="break-words">{i + 1}. {q.text}</li>)}</ol>
        </details>
      )}
      <label htmlFor="reply" className="mt-6 block font-semibold">Your client's reply</label>
      <textarea id="reply" className="field mt-2 h-40 resize-y" value={reply} disabled={busy} readOnly={example}
        onChange={(e) => setReply(e.target.value)} placeholder="For example: Budget is $900. My sister approves everything." />
      <p className={`mt-1 text-sm ${over ? "font-semibold text-gap" : "text-soft"}`}>
        {reply.length.toLocaleString()} of {MAX.toLocaleString()} characters
      </p>
      <button className="btn-main mt-3" disabled={busy || over || !reply.trim()} onClick={submit}>Find changes</button>
      <div className="mt-6 space-y-4">
        {busy && <Working steps={["Reading the reply", "Checking each quote", "Still working"]} />}
        {!busy && error && <ErrorBox error={error} retry={submit} />}
        {!busy && !error && proposals && (
          <>
            {!meaningChecked && proposals.length > 0 && (
              <p className="rounded-lg bg-ask-bg p-3 text-ask">The second check did not finish. Read each quote with extra care.</p>
            )}
            {draft.replyRejected > 0 && (
              <p className="text-soft">{draft.replyRejected} {draft.replyRejected === 1 ? "suggestion was" : "suggestions were"} rejected: no matching words in the reply.</p>
            )}
            {proposals.length === 0 ? (
              <div className="card p-4">
                <p className="font-semibold">No changes are waiting.</p>
                <button className="btn-plain mt-3" onClick={() => go("Brief")}>Open the brief</button>
              </div>
            ) : (
              <ul className="space-y-4" aria-label="Suggested changes">
                {proposals.map((p) => (
                  <li key={p.id} className="card p-4">
                    {p.conflict && (
                      <p className="mb-3 rounded-lg bg-gap-bg p-3 font-semibold text-gap">
                        This is different from what the client said before. Which one is right?
                      </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Side title="Before" point={p.before} />
                      <Side title="After" point={p.after} />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button className="btn-main" onClick={() => decide(p, true)} aria-label={`Accept: ${p.after.statement}`}>Accept</button>
                      <button className="btn-plain" onClick={() => decide(p, false)} aria-label={`Reject: ${p.after.statement}`}>Reject</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function Side({ title, point }: { title: string; point: Point | null }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <p className="text-sm text-soft">{title}{point && `: ${CATEGORY_NAME[point.category]}`}</p>
      {point ? (
        <>
          <p className="mt-1 mb-2 font-semibold break-words">{point.statement}</p>
          <Badge point={point} />
          {point.quote && <p className="mt-2 text-sm break-words"><span className="quote">“{point.quote}”</span></p>}
          {point.label === "unclear" && point.reason && <p className="mt-1 text-sm text-ask">{point.reason}</p>}
        </>
      ) : <p className="mt-1">Not in the brief yet</p>}
    </div>
  );
}
