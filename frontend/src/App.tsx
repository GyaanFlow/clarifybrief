import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./api";
import { Brief } from "./Brief";
import { Drafts } from "./Drafts";
import { PrintedBrief } from "./download";
import { type Draft, EMPTY, KEY, MAX, STEPS, type Step, accept, addExtra, addedPoint, askAbout, changeOf, hasWork, joinProposals, load, markSent, mergeQuestions, ownQuestion, save, splitQuestions, stillOpen } from "./draft";
import { EXAMPLE, exampleDraft, recordedOn } from "./example";
import { ReviewLoading } from "./Loading";
import { Footer, InfoPage, Menu, PAGES, usePage } from "./Pages";
import { Paste } from "./Paste";
import { type Project, forget, isBlank, keep, nameOf, newId } from "./projects";
import { Questions } from "./Questions";
import { Reply } from "./Reply";
import { ScopeGuard } from "./ScopeGuard";
import { Review } from "./Review";
import type { Person, Point, Proposal, Question, ScopeItem, Span } from "./types";
import { Brand, ErrorBox, UndoBar } from "./ui";

type Job = "people" | "analyze" | "builder" | "reply" | "scope";
interface Removed { verb: "Removed" | "Accepted" | "Rejected"; what: string; focus: string; before: Draft; after: Draft }

const barButton = "min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-mist transition-colors enabled:hover:bg-ink-2 enabled:hover:text-white disabled:invisible md:text-base";

export function App() {
  const [draft, setDraft] = useState<Draft>(load);
  const [page, leavePage] = usePage();
  const [busy, setBusy] = useState<Job | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Job, api.ApiError | null>>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [spoken, say] = useState("");
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [waking, setWaking] = useState(false);
  const [people, setPeople] = useState<Person[]>([]); // Found in the pasted text, so that the visitor can say who they are.
  const [meaningChecked, setMeaningChecked] = useState(true);
  // While the saved example is open, this holds the visitor's own draft, and nothing is saved or sent.
  const [own, setOwn] = useState<Draft | null>(null);
  // True just after a review arrives, so that its highlights are drawn once and not on every visit.
  const [fresh, setFresh] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [copy, setCopy] = useState(""); // The name of the brief that was put aside when its message was checked again.
  const main = useRef<HTMLElement>(null);
  const adopted = useRef<Draft | null>(null); // Came from another tab, so this tab must not send it back.
  // Answers that arrive after "Start again" must not bring the old draft back.
  const round = useRef(0);

  const update = useCallback((change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change })), []);
  useEffect(() => {
    if (own || adopted.current === draft) return;
    const open = save(draft);
    setUnsaved(!(draft.id ? keep(draft) && open : open));
  }, [draft, own]);

  // Two tabs share one browser, and each one saves its open draft. Neither may overwrite the other's work.
  useEffect(() => {
    const other = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue || own || busy || isBlank(draft)) return;
      const next = load();
      if (next.id === draft.id && (draft.id || (next.message === draft.message && next.text === draft.text))) {
        adopted.current = { ...next, step: draft.step };
        setDraft(adopted.current);
      } else if (!draft.id) update({ id: newId() }); // Now it has its own place under "Your drafts".
    };
    addEventListener("storage", other);
    return () => removeEventListener("storage", other);
  }, [draft, own, busy, update]);

  // The Back button of a phone goes to the last step, and does not leave the app.
  useEffect(() => {
    if (!location.hash.startsWith("#/")) history.replaceState({ step: draft.step, example: false }, "");
  }, []);
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      if (!e.state?.step || location.hash.startsWith("#/")) return;
      if (busy === "analyze") stop();
      if (own && !e.state.example) return closeExample(false);
      setFresh(false);
      if (draft.points.length && STEPS.includes(e.state.step)) update({ step: e.state.step });
      toTop();
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  });

  useEffect(() => {
    // A free server sleeps when nobody visits, so wake it before it is needed.
    const slow = setTimeout(() => setWaking(true), 2500);
    api.wake().catch(() => false).finally(() => { clearTimeout(slow); setWaking(false); });
    return () => clearTimeout(slow);
  }, []);

  useEffect(() => {
    if (!fresh) return;
    const done = setTimeout(() => setFresh(false), 2500);
    return () => clearTimeout(done);
  }, [fresh]);

  function toTop() {
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }

  function go(step: Step) {
    setFresh(false);
    visit(step);
    update({ step });
    toTop();
  }

  /** Adds a place for the Back button to return to. */
  function visit(to: Step, example = !!own) {
    const state = { step: to, example };
    if (location.hash.startsWith("#/")) leavePage(state);
    else if (history.state?.step !== to || history.state?.example !== example) history.pushState(state, "");
  }

  function stop() {
    api.stop();
    round.current += 1;
    setBusy(null);
    say("Stopped");
  }

  async function run<T>(job: Job, work: () => Promise<T>, done: (result: T) => void, next = false) {
    if (busy && !next) return; // `next` continues a job that has just ended.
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
      if (mine === round.current) setBusy((now) => (now === job ? null : now));
    }
  }

  function openExample() {
    visit("Review", true);
    round.current += 1; // An answer that is still on its way belongs to the visitor's draft, not to the example.
    setBusy(null);
    setErrors({});
    setSelected(null);
    setRemoved(null);
    setMeaningChecked(true);
    setOwn(draft);
    setDraft(exampleDraft());
    setFresh(true);
    say("Saved example opened");
    toTop();
  }

  function closeExample(fromButton = true) {
    if (!own) return;
    if (fromButton) visit(own.analysis ? own.step : "Paste", false);
    round.current += 1;
    setBusy(null);
    setErrors({});
    setSelected(null);
    setRemoved(null);
    setDraft({ ...own, step: own.analysis ? own.step : "Paste" });
    setOwn(null);
    say("Saved example closed");
    toTop();
  }

  /** A conversation needs one question first: which of these people are you? */
  const check = () => {
    if (own || !(draft.text.includes("\n") || draft.text.length > MAX)) return analyze(null);
    return run("people", () => api.whoTalks(draft.text), ({ people: found }) => {
      if (found.length > 1) {
        setPeople(found);
        say("This looks like a conversation. Choose which of these people is you.");
      } else analyze(found.length ? [] : null, true);
    });
  };

  const analyze = (me: string[] | null, next = false) => {
    if (!own) toTop(); // The loading screen takes the place of the form.
    return run("analyze", () => own ? Promise.resolve(EXAMPLE.analysis) : api.analyze(draft.text, me), (analysis) => {
      // The new brief takes the place of the old one, so the visitor's work in the old one is put aside first.
      const old = { ...draft, id: newId(), text: draft.message, name: `${nameOf(draft).slice(0, 40)} (before new check)` };
      const worked = !own && hasWork(draft);
      if (worked && !keep(old) && !window.confirm("Your browser cannot keep a copy of your changed brief. Replace it with the new check?")) return;
      setCopy(worked ? old.name : "");
      setErrors({});
      setPeople([]);
      setSelected(null);
      const found = analysis.points.length > 0;
      setDraft({ ...(own ? exampleDraft() : { ...EMPTY, id: draft.id, name: draft.name }), text: draft.text, message: draft.text, me, analysis, points: analysis.points, questions: analysis.questions, unused: analysis.unused ?? [], step: found ? "Review" : "Paste" });
      say(found ? "Review ready" : (analysis.notice ?? ""));
      if (found && !location.hash.startsWith("#/")) { setFresh(true); visit("Review"); toTop(); } // Never moves someone who is reading a page.
    }, next);
  };

  const builder = () =>
    run("builder", () => own ? Promise.resolve(EXAMPLE.builder) : api.builderTest(draft.message, draft.me, draft.points), (result) => {
      setDraft((d) => ({ ...d, builder: result, questions: stillOpen(mergeQuestions(result.questions, d), d.points) }));
      say("Builder Test ready");
    });

  const reply = () => {
    const asked = draft.sent.length ? draft.sent : splitQuestions(draft).shown;
    return run("reply", () => own ? Promise.resolve(EXAMPLE.reply) : api.readReply(draft.message, draft.me, draft.points, asked, draft.reply), (r) => {
      setDraft((d) => ({ ...d, proposals: joinProposals(d, r.proposals, draft.reply), replyRead: draft.reply, replyRejected: r.rejected }));
      setMeaningChecked(r.meaning_checked);
      say(`${r.proposals.length} suggested changes`);
    });
  };

  const setPoints = (points: Point[]) => setDraft((d) => ({ ...d, points, questions: stillOpen(d.questions, points) }));

  const type = useCallback((key: string, text: string | null) => setDraft((d) => {
    const { [key]: _, ...typing } = d.typing;
    return { ...d, typing: text === null ? typing : { ...typing, [key]: text } };
  }), []);

  /** One step of undo. `focus` is the button to return to after an undo. */
  function remove(what: string, focus: string, change: Partial<Draft>) {
    const after = { ...draft, ...change };
    setDraft(after);
    setRemoved({ verb: "Removed", what, focus, before: draft, after });
    say(`Removed: ${what}`);
  }
  const removePoint = (p: Point) => {
    const points = draft.points.filter((x) => x.id !== p.id);
    remove(p.statement, `remove-${p.id}`, { points, questions: stillOpen(draft.questions, points) });
  };
  const removeQuestion = (q: Question) =>
    remove(q.text, `remove-${q.id}`, { questions: draft.questions.filter((x) => x.id !== q.id), dropped: [...draft.dropped, q.id] });

  /** Changes the wording of a question, or adds a new one when there is no question yet. */
  function saveQuestion(q: Question | null, text: string, options: string[]) {
    if (!q) update({ questions: [ownQuestion(text, options), ...draft.questions] });
    else update({ questions: draft.questions.map((x) => (x.id === q.id ? { ...x, text, options } : x)), rewritten: { ...draft.rewritten, [q.id]: { text, options } } });
    say(q ? "Question changed" : "Question added");
  }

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
    update({ points: before.points, questions: before.questions, ticked: before.ticked, dropped: before.dropped, unused: before.unused,
      proposals: before.proposals, changes: before.changes, decided: before.decided });
    setRemoved(null);
    say(`Restored: ${what}`);
    requestAnimationFrame(() => document.getElementById(focus)?.focus());
  }
  // Any later change to these lists ends the undo, so it can never overwrite newer work.
  const canUndo = removed && (["points", "questions", "ticked", "unused", "proposals", "changes", "decided"] as const).every((k) => draft[k] === removed.after[k]);
  // An accepted or rejected change is undone where it was decided, and not on another step.
  const undoBar = canUndo && (removed.verb === "Removed") === (draft.step !== "Reply") && (
    <UndoBar key={removed.focus} what={removed.what} verb={removed.verb} quiet={removed.verb !== "Removed"} undo={() => undo(removed)}
      close={() => { setRemoved(null); main.current?.focus({ preventScroll: true }); }} />
  );

  function decide(p: Proposal, yes: boolean) {
    const points = yes ? accept(draft.points, p) : draft.points;
    const after = { ...draft, points, questions: stillOpen(draft.questions, points), proposals: (draft.proposals ?? []).filter((x) => x.id !== p.id),
      changes: yes ? [...draft.changes, changeOf(draft.points, p)] : draft.changes };
    setDraft(after);
    setRemoved({ verb: yes ? "Accepted" : "Rejected", what: p.after.statement, focus: `accept-${p.id}`, before: draft, after });
    say(yes ? "Accepted" : "Rejected");
    // The button that was pressed is gone, so keyboard users continue at the next change.
    requestAnimationFrame(() => document.querySelector<HTMLElement>("#changes li button, #changes .btn-main")?.focus({ preventScroll: true }));
  }

  /** Scope Guard compares with the brief as it is now, so the visitor's own lines count too. */
  const scope = () =>
    run("scope", () => api.checkScope(draft.points, draft.later), (result) => {
      update({ scope: result, decided: {} });
      say(result.items.length ? `${result.items.length} requests found` : "No requests found");
    });

  function decideExtra(item: ScopeItem, yes: boolean) {
    const change = addExtra(item);
    const points = yes ? accept(draft.points, change) : draft.points;
    const after: Draft = { ...draft, points, questions: stillOpen(draft.questions, points), decided: { ...draft.decided, [item.id]: yes ? "added" : "left" },
      changes: yes ? [...draft.changes, changeOf(draft.points, change)] : draft.changes };
    setDraft(after);
    setRemoved({ verb: yes ? "Accepted" : "Rejected", what: item.after.statement, focus: `accept-${item.id}`, before: draft, after });
    say(yes ? "Added to the brief" : "Left out");
  }

  const mine = own ?? draft; // The visitor's own draft, also while the example is open.

  /** Puts another draft on the screen. Nothing about the last one may stay behind. */
  function show(next: Draft, words: string) {
    round.current += 1;
    setBusy(null);
    setErrors({});
    setSelected(null);
    setPeople([]);
    setRemoved(null);
    setMeaningChecked(true);
    setFresh(false);
    setCopy("");
    setOwn(null);
    setDraft(next);
    say(words);
  }

  /** Saves the open draft before another one takes its place. */
  const park = () => isBlank(mine) || keep({ ...mine, id: mine.id || newId() });

  function startNew(): boolean {
    if (!park()) return false;
    show(EMPTY, "Draft saved. New draft opened");
    visit("Paste", false);
    toTop();
    return true;
  }

  function changeTo({ draft: next }: Project): boolean {
    if (!park()) return false;
    show(next, `Opened: ${nameOf(next)}`);
    visit(next.step, false);
    toTop();
    return true;
  }

  function removeDraft(id: string, name: string): boolean {
    if (!window.confirm(`Delete “${name}”? This cannot be undone.`)) return false;
    forget(id);
    if (id === mine.id) {
      save(EMPTY);
      show(EMPTY, "");
    }
    say("Draft deleted");
    return true;
  }

  const ready = draft.points.length > 0;
  const step = ready ? draft.step : "Paste";
  const notice = draft.analysis?.notice;
  const reading = busy === "analyze" && !own; // The saved example answers at once, so it needs no loading screen.
  useEffect(() => {
    // After a failure the form comes back, with the reason in view. On a phone it would be below the screen.
    if (!reading) document.querySelector("[aria-labelledby=paste-title] [role=alert]")?.scrollIntoView({ block: "center" });
  }, [reading]);

  useEffect(() => {
    const name = page === "lost" ? "Page not found" : page ? PAGES[page].title : step === "Paste" ? "" : draft.name.trim() && !own ? `${step}, ${draft.name.trim()}` : step;
    document.title = name ? `${name}: ClarifyBrief` : "ClarifyBrief: know what your client actually said";
  }, [page, step, draft.name, own]);
  useEffect(() => {
    if (page) toTop();
  }, [page]);

  return (
    <>
    {step === "Brief" && !page && <PrintedBrief draft={draft} />}
    <div className={`flex min-h-dvh flex-col pb-[calc(4.25rem+env(safe-area-inset-bottom))] sm:pb-0 ${step === "Brief" && !page ? "print:hidden" : ""}`}>
      <a href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }} className="sr-only focus:not-sr-only focus:bg-card focus:p-3">Skip to content</a>
      <header className="on-ink sticky top-0 z-20 bg-ink text-white [@media(max-height:480px)]:static print:static">
        <div className="wrap flex h-14 items-center justify-between gap-2 sm:h-16">
          <button onClick={() => go(step)} aria-label="ClarifyBrief, back to your draft" className="min-h-11 shrink-0 rounded-md"><Brand /></button>
          {/* A thumb reaches the bottom of a phone more easily, so the steps are there on small screens. */}
          <nav aria-label="Steps" className="fixed inset-x-0 bottom-0 bg-ink pb-[env(safe-area-inset-bottom)] sm:static sm:pb-0 print:hidden">
            <ol className="mx-auto flex max-w-lg px-1 py-1.5 sm:gap-1 sm:p-0">
              {STEPS.map((s, i) => (
                <li key={s} className="min-w-0 flex-1 sm:flex-none">
                  <button onClick={() => go(s)} disabled={(!ready && s !== "Paste") || (busy === "analyze" && !(page && s === step))} aria-current={s === step && !page ? "step" : undefined}
                    className={`flex min-h-13 w-full flex-col items-center justify-center rounded-lg text-xs font-semibold transition-colors sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-2 sm:text-sm md:px-2.5 md:text-base lg:px-4 ${s === step && !page ? "bg-white text-ink" : "text-mist enabled:hover:bg-ink-2 enabled:hover:text-white disabled:opacity-60"}`}>
                    <span className="text-base leading-tight font-bold sm:hidden md:inline">{i + 1} </span>{s}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <div className="flex shrink-0 items-center">
            {page ? null : own ? <button className={barButton} onClick={() => closeExample()}>Close<span className="max-[400px]:sr-only sm:max-lg:sr-only"> the example</span></button>
              : <a className={`${barButton} flex items-center`} href="#/drafts">Drafts</a>}
            <Menu />
          </div>
        </div>
      </header>

      <main id="main" ref={main} tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {page ? <div key={page} className="wrap enter flex-1 py-6 sm:py-10">{page === "drafts"
          ? <Drafts open={mine} busy={!!busy} rename={(name) => (own ? setOwn({ ...own, name }) : update({ name }))} resume={() => { if (own) closeExample(); else visit(step); toTop(); }}
              start={startNew} change={changeTo} remove={removeDraft} />
          : <InfoPage page={page} start={() => go(step)} example={own ? null : openExample} />}</div> : <>
        {own && (
          <div role="note" className="bg-ask-bg text-ask">
            <p className="wrap py-2.5 text-sm sm:text-base">
              <strong>Saved example, recorded on {recordedOn}. The AI is not running now.</strong>{" "}
              The message is invented. Your own draft is safe and comes back when you close the example.
            </p>
          </div>
        )}
        {unsaved && !own && <p role="status" className="bg-ask-bg text-ask"><span className="wrap block py-2.5">Your browser is not saving this draft. Copy what you need before you close this page.</span></p>}
        {copy && !own && step !== "Paste" && (
          <p role="status" className="bg-card"><span className="wrap flex flex-wrap items-center gap-x-2 py-1.5">
            <span>This is a new brief. Your earlier one, with your changes, is under <a className="link" href="#/drafts">Your drafts</a> as “{copy}”.</span>
            <button className="btn-text" onClick={() => setCopy("")}>Close</button>
          </span></p>
        )}
        {waking && !own && <p role="status" className="bg-card"><span className="wrap block py-2.5">Starting the server. This can take about one minute.</span></p>}
        {reading && <ReviewLoading text={draft.text} stop={stop} />}
        {step === "Paste" && !reading && (
          <Paste text={draft.text} busy={busy === "people" || busy === "analyze"} setText={(text) => { update({ text }); setPeople([]); }} submit={check}
            people={people} chosen={analyze} example={!!own} openExample={openExample} stop={stop}>
            {!busy && errors.people && <ErrorBox error={errors.people} retry={check} openExample={openExample} />}
            {busy !== "analyze" && errors.analyze && <ErrorBox error={errors.analyze} retry={check} openExample={openExample} />}
            {!busy && !errors.analyze && !ready && notice && draft.text === draft.message && <p role="alert" className="rounded-lg bg-ask-bg p-4 font-semibold text-ask">{notice}</p>}
          </Paste>
        )}
        {step !== "Paste" && <div key={step} className={`wrap enter flex-1 py-6 sm:py-10 ${fresh ? "fresh" : ""}`}>
        {notice && <p className="mb-6 rounded-lg bg-ask-bg p-3 font-semibold text-ask">{notice}</p>}
        {step === "Review" && <Review draft={draft} selected={selected} select={setSelected} go={go} placeWords={placeWords} undoBar={undoBar} />}
        {step === "Brief" && <Brief draft={draft} setPoints={setPoints} setTicked={(ticked) => update({ ticked })} say={say} remove={removePoint} type={type} undoBar={undoBar} />}
        {step === "Questions" && (
          <Questions draft={draft} busy={busy === "builder"} error={errors.builder ?? null} run={builder} go={go} say={say}
            show={update} remove={removeQuestion} save={saveQuestion} type={type} stop={stop} undoBar={undoBar} setSent={(sent) => { if (!own) setDraft((d) => ({ ...d, ...markSent(d, sent) })); }} />
        )}
        {step === "Reply" && (
          <>
            <div role="group" aria-label="What did your client send?" className="mb-6 grid max-w-xl grid-cols-2 gap-1 rounded-xl bg-line/60 p-1">
              {([["reply", "Answers to my questions"], ["later", "A later request"]] as const).map(([value, name]) => (
                <button key={value} aria-pressed={draft.after === value} onClick={() => update({ after: value })}
                  className={`min-h-11 rounded-lg px-2 py-1.5 text-sm leading-tight font-semibold transition-colors sm:text-base ${draft.after === value ? "bg-ink text-white" : "hover:bg-card"}`}>{name}</button>
              ))}
            </div>
            {draft.after === "reply" ? (
              <Reply draft={draft} example={!!own} busy={busy === "reply"} error={errors.reply ?? null} meaningChecked={meaningChecked} go={go}
                setReply={(text) => update({ reply: text })} submit={reply} stop={stop} answered={({ questions }) => update({ sent: questions })} undoBar={undoBar} decide={decide} />
            ) : (
              <ScopeGuard draft={draft} example={!!own} busy={busy === "scope"} error={errors.scope ?? null} submit={scope} stop={stop} undoBar={undoBar} decide={decideExtra} say={say} go={go}
                set={update} />
            )}
          </>
        )}
        </div>}
        </>}
      </main>
      <p aria-live="polite" className="sr-only">{spoken}</p>
      <Footer />
    </div>
    </>
  );
}
