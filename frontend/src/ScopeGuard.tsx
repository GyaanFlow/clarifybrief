// Scope Guard: is a later request already agreed, or is it extra work?
import type { ReactNode } from "react";
import type { ApiError } from "./api";
import { type Draft, MAX, changeRequestText } from "./draft";
import { ChangesLoading, Working } from "./Loading";
import type { ScopeItem, Verdict } from "./types";
import { AiWork, CopyButton, ErrorBox, Quote } from "./ui";

interface Props {
  draft: Draft;
  example: boolean;
  busy: boolean;
  error: ApiError | null;
  submit: () => void;
  stop: () => void;
  undoBar: ReactNode;
  decide: (item: ScopeItem, yes: boolean) => void;
  set: (change: Partial<Pick<Draft, "later" | "cost" | "extraTime">>) => void;
  say: (s: string) => void;
  go: (s: Draft["step"]) => void;
}

const SAMPLE = "Looks great so far! Can you also add online ordering? And please make it live one week earlier.";
const VERDICTS: Record<Verdict, { symbol: string; name: string; look: string; why: string }> = {
  changes: { symbol: "≠", name: "Different", look: "bg-gap-bg text-gap", why: "This is not what the brief says." },
  new: { symbol: "+", name: "New", look: "bg-ask-bg text-ask", why: "No line of the brief covers this." },
  unsure: { symbol: "?", name: "Maybe extra", look: "bg-ask-bg text-ask", why: "The brief has something close, but it does not clearly include this. Ask before you start." },
  open: { symbol: "!", name: "Was open", look: "bg-paper text-ink", why: "The brief still lists this as open, so this may settle it." },
  agreed: { symbol: "✓", name: "In the brief", look: "bg-ok-bg text-ok", why: "The brief already includes this." },
};

export function ScopeGuard({ draft, example, busy, error, submit, stop, undoBar, decide, set, say, go }: Props) {
  const { later, scope, decided } = draft;
  const over = later.length > MAX;
  const items = scope?.items ?? [];
  const extra = items.filter((i) => ["new", "changes", "unsure"].includes(i.verdict)).length;
  const chars = Array.from(later);
  return (
    <section aria-labelledby="scope-title">
      <h1 id="scope-title" className="title">Scope Guard: is this extra work?</h1>
      <p className="mt-3 max-w-2xl text-soft">Paste a message that your client sent after you agreed on the brief. Each request is compared with the brief as it is now.</p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[5fr_6fr] lg:gap-10">
        <div className="card min-w-0 p-4 sm:p-6 lg:sticky lg:top-20">
          <label htmlFor="later" className="block text-lg font-semibold">Your client's later message</label>
          <textarea id="later" className="field words mt-2 h-44 resize-y text-lg leading-relaxed" value={later} disabled={busy} readOnly={example}
            onChange={(e) => set({ later: e.target.value })} placeholder={`For example: ${SAMPLE}`} />
          <p className={`mt-1 text-sm ${over ? "font-semibold text-gap" : "text-soft"}`}>{later.length.toLocaleString()} of {MAX.toLocaleString()} characters</p>
          {example ? <p className="mt-3 rounded-lg bg-ask-bg p-3 text-ask">The saved example has no later message. Close it to try this with the real AI.</p> : (
            <div className="mt-3 flex flex-wrap gap-3">
              <button className="btn-main" disabled={busy || over || !later.trim()} onClick={submit}>Compare with the brief</button>
              {!later && <button className="btn-text" onClick={() => set({ later: SAMPLE })}>Use an invented message</button>}
            </div>
          )}
        </div>
        <div className="min-w-0 space-y-4">
          {!busy && !error && !scope && (
            <p className="rounded-2xl border border-dashed border-edge p-5 text-soft">
              Each request appears here as already in the brief, different or new, with your client's words and the line of the brief. When there is doubt, it counts as possible extra work.
            </p>
          )}
          {busy && <><div className="card p-1.5"><Working steps={["Reading the message", "Comparing it with the brief", "Still working"]} stop={stop} /></div><ChangesLoading /></>}
          {!busy && undoBar}
          {!busy && error && <ErrorBox error={error} retry={submit} />}
          {!busy && !error && scope && (
            <>
              <p className="text-lg font-semibold">
                {!items.length ? "This message asks for nothing that we could find. Read it once yourself."
                  : extra ? `${extra} of ${items.length} ${items.length === 1 ? "request is" : "requests are"} new, different or not clearly included.`
                  : "We found no extra work in this message."}
              </p>
              {scope.rejected > 0 && <p className="text-soft">{scope.rejected} {scope.rejected === 1 ? "suggestion was" : "suggestions were"} rejected: no matching words in the message.</p>}
              {items.length > 0 && (
                <ul className="space-y-4" aria-label="Requests">
                  {items.map((i) => <Item key={i.id} item={i} state={decided[i.id]} decide={decide} />)}
                </ul>
              )}
              {scope.unused.length > 0 && (
                <p className="text-sm break-words text-soft">
                  Not used: {scope.unused.map((s) => `“${chars.slice(s.start, s.end).join("").replace(/\s+/g, " ")}”`).join(", ")}
                </p>
              )}
              {items.length > 0 && (
                <div className="card p-4 sm:p-5">
                  <h2 className="text-xl font-bold">Answer your client</h2>
                  {extra > 0 && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-1 font-semibold">Extra cost
                        <input className="field py-2 font-normal" value={draft.cost} maxLength={100} onChange={(e) => set({ cost: e.target.value })} placeholder="To be confirmed" />
                      </label>
                      <label className="grid gap-1 font-semibold">Effect on the date
                        <input className="field py-2 font-normal" value={draft.extraTime} maxLength={100} onChange={(e) => set({ extraTime: e.target.value })} placeholder="To be confirmed" />
                      </label>
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-3">
                    <CopyButton text={changeRequestText(draft)} say={say}>{extra ? "Copy change request" : "Copy answer"}</CopyButton>
                    <button className="btn-plain" onClick={() => go("Brief")}>Open the brief</button>
                  </div>
                </div>
              )}
              <AiWork calls={scope.ai_calls} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Item({ item, state, decide }: { item: ScopeItem; state?: "added" | "left"; decide: Props["decide"] }) {
  const { verdict, before, after } = item;
  const look = VERDICTS[verdict];
  return (
    <li className="card rise p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-lg leading-snug font-semibold break-words">{after.kind === "exclusion" && !/^no\b/i.test(after.statement) && "Not wanted: "}{after.statement}</p>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-sm leading-tight font-semibold ${look.look}`}><span aria-hidden="true">{look.symbol}</span>{look.name}</span>
      </div>
      <p className="mt-2 break-words"><span className="sr-only">Client's words: </span><Quote of={after} /></p>
      <p className="mt-2 text-sm text-soft">{look.why}</p>
      {before && verdict !== "new" && (
        <p className="mt-2 rounded-lg bg-paper p-3 text-sm break-words">
          <span className="block text-soft">In the brief{before.label !== "confirmed" && ", still open"}</span>{before.statement}
          {before.quote && <span className="mt-1 block"><Quote of={before} /></span>}
        </p>
      )}
      {verdict !== "agreed" && (state ? <p className="mt-3 font-semibold">{state === "added" ? "✓ Added to the brief" : "Left out of the brief"}</p> : (
        <div className="mt-3 flex flex-wrap gap-3">
          <button id={`accept-${item.id}`} className="btn-main" onClick={() => decide(item, true)} aria-label={`Client agreed: add to brief: ${after.statement}`}>Client agreed: add to brief</button>
          <button className="btn-plain" onClick={() => decide(item, false)} aria-label={`Leave out: ${after.statement}`}>Leave out</button>
        </div>
      ))}
    </li>
  );
}
