import type { ReactNode } from "react";
import type { ApiError } from "./api";
import { type Draft, MAX, type SentList, isSent } from "./draft";
import { CATEGORY_NAME, type Point, type Proposal } from "./types";
import { ChangesLoading, Tick, Working } from "./Loading";
import { Badge, ErrorBox, Quote } from "./ui";

interface Props {
  draft: Draft;
  example: boolean;
  busy: boolean;
  error: ApiError | null;
  meaningChecked: boolean;
  setReply: (t: string) => void;
  submit: () => void;
  stop: () => void;
  answered: (list: SentList) => void;
  undoBar: ReactNode;
  decide: (p: Proposal, yes: boolean) => void;
  go: (s: Draft["step"]) => void;
}

export function Reply({ draft, example, busy, error, meaningChecked, setReply, submit, stop, answered, undoBar, decide, go }: Props) {
  const { reply, proposals } = draft;
  const over = reply.length > MAX;
  return (
    <section aria-labelledby="reply-title">
      <h1 id="reply-title" className="title">Update the brief from the reply</h1>
      <p className="mt-3 text-soft">Paste what your client answered. Nothing changes until you accept it.</p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[5fr_6fr] lg:gap-10">
      <div className="card min-w-0 p-4 sm:p-6 lg:sticky lg:top-20">
      {draft.sentLists.length > 1 && (
        <label className="mb-4 grid gap-1 font-semibold">Which questions did your client answer?
          <select className="field py-2 font-normal" value={draft.sentLists.findIndex((l) => isSent(draft, l))} disabled={busy}
            onChange={(e) => answered(draft.sentLists[+e.target.value])}>
            {draft.sentLists.map((l, i) => <option key={i} value={i}>{listName(l, i === draft.sentLists.length - 1)}</option>)}
          </select>
          <span className="text-sm font-normal text-soft">You copied more than one list. The numbers in the reply belong to the list you choose.</span>
        </label>
      )}
      {draft.sent.length > 0 && (
        <details className="mb-4 rounded-lg bg-paper px-4 py-2.5">
          <summary className="min-h-6 cursor-pointer font-semibold">Questions you sent ({draft.sent.length})</summary>
          <ol className="mt-2 space-y-1">{draft.sent.map((q, i) => <li key={q.id} className="break-words">{i + 1}. {q.text}</li>)}</ol>
        </details>
      )}
      <label htmlFor="reply" className="block text-lg font-semibold">Your client's reply</label>
      <textarea id="reply" className="field words mt-2 h-44 resize-y text-lg leading-relaxed" value={reply} disabled={busy} readOnly={example}
        onChange={(e) => setReply(e.target.value)} placeholder="For example: Budget is $900. My sister approves everything." />
      <p className={`mt-1 text-sm ${over ? "font-semibold text-gap" : "text-soft"}`}>
        {reply.length.toLocaleString()} of {MAX.toLocaleString()} characters
      </p>
      <button className="btn-main mt-3 w-full sm:w-auto" disabled={busy || over || !reply.trim()} onClick={submit}>Find changes</button>
      </div>
      <div id="changes" className="min-w-0 space-y-4">
        {!busy && !error && !proposals && (
          <p className="rounded-2xl border border-dashed border-edge p-5 text-soft">
            Suggested changes appear here. Each one shows the brief before and after, with the words from the reply as proof.
          </p>
        )}
        {busy && <><div className="card p-1.5"><Working steps={["Reading the reply", "Checking each quote", "Still working"]} stop={stop} /></div><ChangesLoading /></>}
        {!busy && undoBar}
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
              <div className="card rise flex flex-wrap items-center gap-4 p-5">
                {draft.changes.length > 0 && <Tick />}
                <p className="min-w-0 flex-1 basis-44">
                  <span className="block text-lg font-semibold">No changes are waiting.</span>
                  {draft.changes.length > 0 && <span className="block text-soft">The brief holds {draft.changes.length} {draft.changes.length === 1 ? "change" : "changes"} from your client's replies.</span>}
                </p>
                <button className="btn-main" onClick={() => go("Brief")}>Open the brief</button>
              </div>
            ) : (
              <ul className="space-y-4" aria-label="Suggested changes">
                {proposals.map((p) => (
                  <li key={p.id} className="card rise p-4 sm:p-5">
                    {p.conflict && (
                      <p className="mb-3 rounded-lg bg-gap-bg p-3 font-semibold text-gap">
                        This is different from what the client said before. Which one is right?
                      </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Side title="Before" point={p.before} />
                      <Side title="After" point={p.after} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:flex">
                      <button id={`accept-${p.id}`} className="btn-main" onClick={() => decide(p, true)} aria-label={`Accept: ${p.after.statement}`}>Accept</button>
                      <button className="btn-plain" onClick={() => decide(p, false)} aria-label={`Reject: ${p.after.statement}`}>Reject</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      </div>
    </section>
  );
}

const listName = ({ at, questions }: SentList, last: boolean) =>
  `${last ? "The latest" : "An earlier list"}: ${questions.length} ${questions.length === 1 ? "question" : "questions"}${at && `, copied ${new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`}`;

function Side({ title, point }: { title: string; point: Point | null }) {
  return (
    <div className={`rounded-lg p-3 ${title === "After" ? "ring-2 ring-ink" : "bg-paper"}`}>
      <p className="text-sm text-soft">{title}{point && `: ${CATEGORY_NAME[point.category]}`}</p>
      {point ? (
        <>
          <p className="mt-1 mb-2 text-lg leading-snug font-semibold break-words">{point.statement}</p>
          <Badge point={point} />
          {point.quote && <p className="mt-2 text-sm break-words"><Quote of={point} /></p>}
          {point.label === "unclear" && point.reason && <p className="mt-1 text-sm text-ask">{point.reason}</p>}
        </>
      ) : <p className="mt-1">Not in the brief yet</p>}
    </div>
  );
}
