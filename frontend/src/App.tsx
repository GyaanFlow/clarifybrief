import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./api";
import { Brief } from "./Brief";
import { PrintedBrief } from "./download";
import { type Draft, EMPTY, STEPS, type Step, accept, addedPoint, askAbout, load, mergeQuestions, save, stillOpen } from "./draft";
import { Paste } from "./Paste";
import { Questions } from "./Questions";
import { Reply } from "./Reply";
import { Review } from "./Review";
import type { Point, Proposal, Question, Span } from "./types";
import { ErrorBox, UndoBar, Working } from "./ui";

type Job = "analyze" | "builder" | "reply";
interface Removed { what: string; focus: string; before: Draft; after: Draft }

export function App() {
  const [draft, setDraft] = useState<Draft>(load);
  const [busy, setBusy] = useState<Job | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Job, api.ApiError | null>>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [spoken, say] = useState("");
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [waking, setWaking] = useState(false);
  const [meaningChecked, setMeaningChecked] = useState(true);
  const main = useRef<HTMLElement>(null);
  // Answers that arrive after "Start again" must not bring the old draft back.
  const round = useRef(0);

  const update = useCallback((change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change })), []);
  useEffect(() => save(draft), [draft]);

  useEffect(() => {
    // A free server sleeps when nobody visits, so wake it before it is needed.
    const slow = setTimeout(() => setWaking(true), 2500);
    api.wake().catch(() => false).finally(() => { clearTimeout(slow); setWaking(false); });
    return () => clearTimeout(slow);
  }, []);

  function go(step: Step) {
    update({ step });
    window.scrollTo(0, 0);
    main.current?.focus();
  }

  async function run<T>(job: Job, work: () => Promise<T>, done: (result: T) => void) {
    if (busy) return;
    const mine = round.current;
    setBusy(job);
    setErrors((e) => ({ ...e, [job]: null }));
    try {
      const result = await work();
      if (mine === round.current) done(result);
    } catch (e) {
      const error = e instanceof api.ApiError ? e : new api.ApiError("Something went wrong in this page. Please try again.", true);
      if (mine === round.current) setErrors((x) => ({ ...x, [job]: error }));
    } finally {
      if (mine === round.current) setBusy(null);
    }
  }

  const analyze = () =>
    run("analyze", () => api.analyze(draft.text), (analysis) => {
      setErrors({});
      setSelected(null);
      const found = analysis.points.length > 0;
      setDraft({ ...EMPTY, text: draft.text, message: draft.text, analysis, points: analysis.points, questions: analysis.questions, unused: analysis.unused ?? [], step: found ? "Review" : "Paste" });
      say(found ? "Review ready" : (analysis.notice ?? ""));
      if (found) { window.scrollTo(0, 0); main.current?.focus(); }
    });

  const builder = () =>
    run("builder", () => api.builderTest(draft.message, draft.points), (result) => {
      setDraft((d) => ({ ...d, builder: result, questions: stillOpen(mergeQuestions(result.questions, d), d.points) }));
      say("Builder Test ready");
    });

  const reply = () => {
    const shown = draft.showAll ? draft.questions : draft.questions.slice(0, 5);
    const asked = draft.sent.length ? draft.sent : shown;
    return run("reply", () => api.readReply(draft.message, draft.points, asked, draft.reply), (r) => {
      update({ proposals: r.proposals, replyRejected: r.rejected });
      setMeaningChecked(r.meaning_checked);
      say(`${r.proposals.length} suggested changes`);
    });
  };

  const setPoints = (points: Point[]) => setDraft((d) => ({ ...d, points, questions: stillOpen(d.questions, points) }));

  /** One step of undo. `focus` is the button to return to after an undo. */
  function remove(what: string, focus: string, change: Partial<Draft>) {
    const after = { ...draft, ...change };
    setDraft(after);
    setRemoved({ what, focus, before: draft, after });
    say(`Removed: ${what}`);
  }
  const removePoint = (p: Point) => {
    const points = draft.points.filter((x) => x.id !== p.id);
    remove(p.statement, `remove-${p.id}`, { points, questions: stillOpen(draft.questions, points) });
  };
  const removeQuestion = (q: Question) =>
    remove(q.text, `remove-${q.id}`, { questions: draft.questions.filter((x) => x.id !== q.id), dropped: [...draft.dropped, q.id] });

  /** Client words that no point covers: add them to the brief, ask about them or hide them. */
  function placeWords(words: string, span: Span, action: "add" | "ask" | "ignore") {
    const unused = draft.unused.filter((s) => s.start !== span.start);
    if (action === "ignore") return remove(words, `ignore-${span.start}`, { unused });
    if (action === "ask") {
      update({ unused, questions: [askAbout(words, span), ...draft.questions].sort((a, b) => b.priority - a.priority) });
      say(`Question added: ${words}`);
    } else {
      update({ unused, points: [...draft.points, addedPoint(words, "detail")] });
      say(`Added to the brief: ${words}`);
    }
    document.getElementById("unused-title")?.focus();
  }

  function undo({ what, focus, before }: Removed) {
    update({ points: before.points, questions: before.questions, ticked: before.ticked, dropped: before.dropped, unused: before.unused });
    setRemoved(null);
    say(`Restored: ${what}`);
    requestAnimationFrame(() => document.getElementById(focus)?.focus());
  }
  // Any later change to these lists ends the undo, so it can never overwrite newer work.
  const canUndo = removed && (["points", "questions", "ticked", "unused"] as const).every((k) => draft[k] === removed.after[k]);
  const undoBar = canUndo && (
    <UndoBar key={removed.focus} what={removed.what} undo={() => undo(removed)}
      close={() => { setRemoved(null); main.current?.focus({ preventScroll: true }); }} />
  );

  function decide(p: Proposal, yes: boolean) {
    setDraft((d) => {
      const points = yes ? accept(d.points, p) : d.points;
      return { ...d, points, questions: stillOpen(d.questions, points), proposals: (d.proposals ?? []).filter((x) => x.id !== p.id) };
    });
    say(yes ? "Accepted" : "Rejected");
  }

  function clear() {
    if (draft.analysis && !window.confirm("Clear this draft? This cannot be undone.")) return;
    round.current += 1;
    setBusy(null);
    setErrors({});
    setSelected(null);
    setDraft(EMPTY);
    say("Draft cleared");
  }

  const ready = draft.points.length > 0;
  const step = ready ? draft.step : "Paste";
  const notice = draft.analysis?.notice;

  return (
    <>
    {step === "Brief" && <PrintedBrief draft={draft} />}
    <div className={`mx-auto flex min-h-screen max-w-6xl flex-col px-4 sm:px-6 ${step === "Brief" ? "print:hidden" : ""}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:p-3">Skip to content</a>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line py-3">
        <p className="font-serif text-xl font-bold">Clarify<span className="bg-marker px-0.5">Brief</span></p>
        <nav aria-label="Steps" className="order-last w-full sm:order-none sm:w-auto">
          <ol className="flex justify-between sm:gap-1">
            {STEPS.map((s, i) => (
              <li key={s}>
                <button onClick={() => go(s)} disabled={(!ready && s !== "Paste") || busy === "analyze"} aria-current={s === step ? "step" : undefined}
                  className={`min-h-11 rounded-md px-1.5 text-sm font-semibold disabled:text-soft disabled:opacity-60 sm:px-3 sm:text-base ${s === step ? "underline decoration-marker decoration-4 underline-offset-8" : "enabled:hover:bg-marker/40"}`}>
                  <span className="hidden sm:inline">{i + 1} </span>{s}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <button className="btn-text" onClick={clear} disabled={!draft.text && !draft.analysis}>Clear draft</button>
      </header>

      <main id="main" ref={main} tabIndex={-1} className="flex-1 py-8 outline-none">
        {waking && <p role="status" className="card mb-6 p-3">Starting the server. This can take about one minute.</p>}
        {step !== "Paste" && notice && <p className="mb-6 rounded-lg bg-ask-bg p-3 font-semibold text-ask">{notice}</p>}
        {step === "Paste" && (
          <>
            <Paste text={draft.text} busy={busy === "analyze"} setText={(text) => update({ text })} submit={analyze} />
            <div className="mx-auto mt-6 max-w-3xl space-y-4">
              {busy === "analyze" && <Working steps={["Reading the message", "Checking every quote against the message", "Checking what is missing", "Still working"]} />}
              {busy !== "analyze" && errors.analyze && <ErrorBox error={errors.analyze} retry={analyze} />}
              {!busy && !errors.analyze && !ready && notice && draft.text === draft.message && <p role="alert" className="card bg-ask-bg p-4 font-semibold text-ask">{notice}</p>}
            </div>
          </>
        )}
        {step === "Review" && <Review draft={draft} selected={selected} select={setSelected} go={go} placeWords={placeWords} undoBar={undoBar} />}
        {step === "Brief" && <Brief draft={draft} setPoints={setPoints} setTicked={(ticked) => update({ ticked })} say={say} remove={removePoint} undoBar={undoBar} />}
        {step === "Questions" && (
          <Questions draft={draft} busy={busy === "builder"} error={errors.builder ?? null} run={builder} go={go} say={say}
            setShowAll={(showAll) => update({ showAll })} remove={removeQuestion} undoBar={undoBar} setSent={(sent) => update({ sent })} />
        )}
        {step === "Reply" && (
          <Reply draft={draft} busy={busy === "reply"} error={errors.reply ?? null} meaningChecked={meaningChecked} go={go}
            setReply={(text) => update({ reply: text })} submit={reply} decide={decide} />
        )}
      </main>
      <p aria-live="polite" className="sr-only">{spoken}</p>
      <footer className="border-t border-line py-4 text-sm text-soft">
        The AI suggests. Our code checks every quote. You decide what to send. Made for the CodeOfDuty Hackathon.
      </footer>
    </div>
    </>
  );
}
