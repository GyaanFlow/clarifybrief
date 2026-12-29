// The page that the client opens. It never reads or changes a saved draft, and it calls no server.
import { useEffect, useState } from "react";
import { type Asked, MAX_ANSWER, answersText, readLink } from "./link";
import { Out } from "./Pages";
import { Brand, CopyButton } from "./ui";

const PREFIX = "clarifybrief-answers-1-";
const MONTH = 30 * 24 * 3600 * 1000;

/** One entry for each link. Two links with the same questions share it. */
const keyOf = (asked: Asked[]) => {
  let n = 5381;
  for (const c of JSON.stringify(asked)) n = (n * 33 + c.charCodeAt(0)) >>> 0;
  return PREFIX + n.toString(36);
};

function restore(asked: Asked[]): Given[] | null {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX) && !(Date.now() - (JSON.parse(localStorage.getItem(key)!)?.at ?? 0) < MONTH)) localStorage.removeItem(key);
    }
    const { given } = JSON.parse(localStorage.getItem(keyOf(asked)) ?? "{}");
    const good = Array.isArray(given) && given.length === asked.length && given.every((g, i) =>
      typeof g?.text === "string" && (g.choice === null || g.choice === "" || asked[i].options.includes(g.choice)));
    return good ? given : null;
  } catch {
    return null; // Storage is blocked or damaged. The page still works.
  }
}

interface Given { choice: string | null; text: string } // `choice` is an option, "" for "Something else", or null.

export function Answer() {
  const [asked, setAsked] = useState<Asked[] | null | "reading">("reading");
  const [given, setGiven] = useState<Given[]>([]);
  const [spoken, say] = useState("");
  const [copied, setCopied] = useState(false);

  const [kept, setKept] = useState(false);
  const blank = (questions: Asked[]): Given[] => questions.map((q) => ({ choice: q.options.length ? null : "", text: "" }));

  useEffect(() => {
    document.title = "Questions about your project";
    readLink(location.hash).then((found) => {
      setGiven((found && restore(found)) ?? blank(found ?? []));
      setAsked(found);
    });
  }, []);

  // Phones close pages in the background, and a client may answer in two sittings.
  useEffect(() => {
    if (!Array.isArray(asked)) return;
    try {
      if (given.some((g) => g.choice || g.text)) localStorage.setItem(keyOf(asked), JSON.stringify({ at: Date.now(), given }));
      else localStorage.removeItem(keyOf(asked));
      setKept(true);
    } catch {
      setKept(false);
    }
  }, [asked, given]);

  const set = (i: number, change: Partial<Given>) => { setCopied(false); setGiven((all) => all.map((g, n) => (n === i ? { ...g, ...change } : g))); };
  const text = answersText(given.map((g) => g.choice || (g.choice === "" ? g.text : "")));
  const count = text ? text.split("\n").length : 0;

  return (
    <div className="min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <header className="on-ink bg-ink text-white"><div className="mx-auto flex h-14 max-w-2xl items-center px-4 sm:h-16 sm:px-6"><Brand /></div></header>
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        {asked === "reading" ? <p role="status">Opening the questions…</p> : asked === null ? (
          <p role="alert" className="card bg-ask-bg p-4 font-semibold text-ask">This link is incomplete. Ask for a new one.</p>
        ) : (
          <>
            <h1 className="title">Questions about your project</h1>
            <p className="mt-3 rounded-lg bg-ask-bg p-3 font-semibold text-ask">
              These questions came from the person who sent you this link. Do not enter passwords or card details.
            </p>
            <p className="mt-3 text-soft">Answer what you can and skip the rest. {kept ? "Your answers stay in this browser until you copy or share them, so you can finish later." : "Your answers stay on this page until you copy or share them. Finish before you close it."}</p>
            <ol className="mt-6 space-y-4">
              {asked.map((q, i) => (
                <li key={i}>
                  <fieldset className="card min-w-0 p-4 sm:p-6">
                    <legend className="contents">
                      <span id={`question-${i}`} className="block text-lg leading-snug font-semibold break-words">{i + 1}. {q.text}</span>
                    </legend>
                    {q.options.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {[...q.options, ""].map((o) => (
                          <label key={o} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-edge bg-white px-3 py-2 transition-colors hover:bg-paper has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
                            <input type="radio" name={`answer-${i}`} className="size-5 shrink-0 accent-ink-2" checked={given[i].choice === o} onChange={() => set(i, { choice: o })} />
                            <span className="min-w-0 break-words">{o || "Something else"}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {given[i].choice === "" && (
                      <textarea className="rise field mt-3 h-24 resize-y" maxLength={MAX_ANSWER} value={given[i].text} aria-label={`Your answer to question ${i + 1}`}
                        placeholder="Type your answer" onChange={(e) => set(i, { text: e.target.value })} />
                    )}
                    {q.options.length > 0 && given[i].choice !== null && (
                      <button className="btn-text mt-1" onClick={() => set(i, { choice: null, text: "" })} aria-label={`Clear the answer to question ${i + 1}`}>Clear</button>
                    )}
                  </fieldset>
                </li>
              ))}
            </ol>
            <div className="card mt-6 p-4 sm:p-6">
              <div aria-hidden="true" className="meter mb-3 flex gap-1">{asked.map((_, i) => <span key={i} className={`h-2 flex-1 rounded-full transition-colors duration-300 ${i < count ? "bg-ink" : "bg-line"}`} />)}</div>
              <p className="font-semibold">{count} of {asked.length} answered</p>
              {count > 0 ? (
                <>
                  <p className="mt-1 text-soft">Copy your answers, then paste them in your chat with the person who sent the link.</p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <CopyButton text={text} say={say} copied={() => setCopied(true)}>Copy my answers</CopyButton>
                    {"share" in navigator && <button className="btn-plain" onClick={() => navigator.share({ text }).catch(() => {})}>Share</button>}
                  </div>
                  <button className="btn-text mt-2" onClick={() => { if (window.confirm("Delete all your answers on this page?")) { setCopied(false); setGiven(blank(asked)); } }}>Delete my answers</button>
                  {copied && <p className="mt-3 text-sm whitespace-pre-wrap break-words">{text}</p>}
                </>
              ) : <p className="mt-1 text-soft">Answer at least one question to continue.</p>}
            </div>
          </>
        )}
      </main>
      {/* New tabs, so that answers which are already typed are not lost. */}
      <footer className="mx-auto flex max-w-2xl flex-wrap items-center gap-x-2 px-4 pb-8 text-sm text-soft sm:px-6">
        Made with ClarifyBrief.
        <Out to="/#/how" className="btn-text">How it works</Out>
        <Out to="/#/privacy" className="btn-text">Privacy</Out>
      </footer>
      <p aria-live="polite" className="sr-only">{spoken}</p>
    </div>
  );
}
