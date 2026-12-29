import type { Analysis, BuilderTest, Category, Kind, Point, Proposal, Question, ScopeItem, ScopeResult, Span } from "./types";
import { CATEGORY_NAME } from "./types";

export const STEPS = ["Paste", "Review", "Brief", "Questions", "Reply"] as const;
export type Step = (typeof STEPS)[number];
export const MAX = 5000;
export const MAX_CONVERSATION = 12_000; // With the builder's side. The client's part still has the limit above.

export interface Draft {
  id: string; // Empty until the draft is saved beside others. See projects.ts.
  name: string; // The visitor's own name for it, or empty.
  step: Step;
  text: string;
  message: string; // The text that was analysed. `text` may have changed since.
  me: string[] | null; // The names on the builder's side, when `message` is a conversation.
  analysis: Analysis | null;
  points: Point[];
  questions: Question[];
  sentLists: SentList[]; // Every list that was copied for the client, because the answers may be to an earlier one.
  sent: Question[]; // As the client received them, so that "2. Yes" keeps its meaning after other answers are accepted.
  unused: Span[]; // Client words that no point covers, and that the visitor has not dealt with.
  rewritten: Record<string, Pick<Question, "text" | "options">>; // The visitor's own wording, so that the Builder Test keeps it.
  dropped: string[]; // Questions the visitor removed, so that the Builder Test does not bring them back.
  showAll: boolean;
  showExtras: boolean;
  ticked: string[];
  builder: BuilderTest | null;
  reply: string;
  proposals: Proposal[] | null;
  replyRead: string; // The reply that the last proposals came from.
  replyRejected: number;
  changes: Change[];
  after: "reply" | "later"; // Which half of the last step is open.
  later: string; // A later message from the client, for Scope Guard.
  scope: ScopeResult | null;
  decided: Record<string, "added" | "left">;
  cost: string;
  extraTime: string;
  typing: Record<string, string>; // Lines that are not saved yet, so that opening another step does not lose them.
}

export interface SentList { at: string; questions: Question[] }

/** One accepted change from a client's reply. */
export interface Change { category: Category; before: string | null; after: string; quote: string | null; answer_to?: string | null }

export const EMPTY: Draft = {
  id: "", name: "", step: "Paste", text: "", message: "", me: null, analysis: null, points: [], questions: [], sentLists: [], sent: [], unused: [], rewritten: {}, dropped: [], showAll: false, showExtras: false, ticked: [],
  builder: null, reply: "", proposals: null, replyRead: "", replyRejected: 0, changes: [], after: "reply", later: "", scope: null, decided: {}, cost: "", extraTime: "", typing: {},
};

export const KEY = "clarifybrief-draft-1";

export function load(): Draft {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

/** False means that the browser refused, for example in a private window. The app still works, but the draft is not kept. */
export function save(draft: Draft): boolean {
  try {
    if (draft.text || draft.analysis) localStorage.setItem(KEY, JSON.stringify(draft));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

/** Whether a new check of the message would throw away something that the visitor did. */
export function hasWork(d: Draft): boolean {
  if (!d.analysis) return false;
  return JSON.stringify([d.points, d.questions, d.unused]) !== JSON.stringify([d.analysis.points, d.analysis.questions, d.analysis.unused ?? []])
    || !!(d.builder || d.sent.length || d.changes.length || d.ticked.length || d.reply.trim() || d.later.trim() || Object.values(d.typing).some((t) => t.trim()));
}

const asSent = (list: Question[]) => JSON.stringify(list.map((q) => [q.text, q.options]));
/** Remembers a copied list once, however often it is copied. */
export function markSent(d: Draft, questions: Question[]): Partial<Draft> {
  const before = d.sentLists.length || !d.sent.length ? d.sentLists : [{ at: "", questions: d.sent }]; // A draft from an older version.
  const known = before.some((l) => asSent(l.questions) === asSent(questions));
  return { sent: questions, sentLists: known ? before : [...before, { at: new Date().toISOString(), questions }].slice(-10) };
}
export const isSent = (d: Draft, l: SentList) => asSent(l.questions) === asSent(d.sent);

/** Changes from a new reply join the ones that still wait. Reading the same reply again, or a longer version of it, replaces them. */
export function joinProposals(d: Draft, fresh: Proposal[], reply: string): Proposal[] {
  const run = Date.now().toString(36);
  const again = !d.replyRead || reply.includes(d.replyRead);
  return [...(again ? [] : d.proposals ?? []), ...fresh.map((p) => ({ ...p, id: `${run}-${p.id}` }))];
}

/** Things that only the fullest plan has are extras. They stay behind their own button, so the important questions stand out. */
export function splitQuestions({ questions, builder, showAll, showExtras }: Draft) {
  const later = new Set(builder?.differences.filter((d) => d.result === "Ask later").map((d) => `plan-${d.key}`));
  const main = questions.filter((q) => !later.has(q.id));
  const extras = main.length ? questions.filter((q) => later.has(q.id)) : [];
  const first = main.length ? main : questions;
  return { main: first, extras, shown: [...(showAll ? first : first.slice(0, 5)), ...(showExtras ? extras : [])] };
}

const settled = (p: Point) => p.label === "confirmed";

export const sections = (points: Point[]) => ({
  goal: points.filter((p) => settled(p) && p.category === "goal"),
  deliverables: points.filter((p) => settled(p) && p.kind === "deliverable" && p.category !== "goal"),
  details: points.filter((p) => settled(p) && p.kind === "detail" && p.category !== "goal"),
  client: points.filter((p) => settled(p) && p.kind === "client_task" && p.category !== "goal"),
  excluded: points.filter((p) => settled(p) && p.kind === "exclusion" && p.category !== "goal"),
  open: points.filter((p) => !settled(p)),
});

/** A line from the visitor. It is always marked "Added by you", never as the client's words. */
export const addedPoint = (statement: string, kind: Kind): Point => ({
  id: `you-${Date.now()}`, category: "other", kind, statement, quote: null, spans: [], label: "confirmed",
  source: "added_by_you", reason: null,
});

export function edited(p: Point, statement: string): Point {
  const builds = p.label === "missing" && (p.category === "pages" || p.category === "features");
  return {
    ...p, statement, kind: builds ? "deliverable" : p.kind, label: "confirmed", source: "added_by_you",
    quote: null, spans: [], reason: null,
  };
}

/** A question that the visitor made from the client's unused words. */
export const askAbout = (words: string, { start }: Span): Question => ({
  id: `q-unused-${start}`, text: `You wrote “${words}”. Should this be part of the project?`,
  options: ["Yes", "No", "Not decided yet"], why: "No point in the brief covers these words.", priority: 95, from_builder_test: false,
});
/** A question that the visitor wrote. It comes first, because the visitor chose to ask it. */
export const ownQuestion = (text: string, options: string[]): Question => ({
  id: `q-own-${Date.now()}`, text, options, why: "Added by you.", priority: 97, from_builder_test: false,
});
export const isOurs = (q: Question) => q.id.startsWith("q-unused-") || q.id.startsWith("q-own-");

// The server and the answer link accept no more than this.
export const MAX_QUESTION = 500;
export const MAX_CHOICES = 8;
const MAX_CHOICE = 200;
/** One answer choice on each line. */
export const choices = (lines: string) =>
  [...new Set(lines.split("\n").map((x) => x.trim().slice(0, MAX_CHOICE)).filter(Boolean))].slice(0, MAX_CHOICES);

/** The Builder Test makes a new list. Keep what the visitor added, and leave out what the visitor removed. */
export function mergeQuestions(fresh: Question[], d: Draft): Question[] {
  return [...d.questions.filter(isOurs), ...fresh.filter((q) => !d.dropped.includes(q.id)).map((q) => ({ ...q, ...d.rewritten[q.id] }))].sort((a, b) => b.priority - a.priority);
}

/** Questions about a point disappear once that point is settled or removed. */
export function stillOpen(questions: Question[], points: Point[]): Question[] {
  const open = new Set(points.filter((p) => !settled(p)).map((p) => `q-${p.id}`));
  return questions.filter((q) => {
    if (q.from_builder_test || isOurs(q)) return true;
    if (q.id.startsWith("q-conflict-")) {
      const category = q.id.slice("q-conflict-".length);
      return points.filter((p) => p.category === category && !settled(p)).length > 1;
    }
    return open.has(q.id);
  });
}

const ONE_VALUE = ["deadline", "start_date", "budget"];

/** The point that a change replaces now. A second answer about one point is added, so that the first is not lost. */
function replaced(points: Point[], { before, after }: Proposal): Point | undefined {
  const now = before ? points.find((p) => p.id === before.id) : undefined;
  return now?.source === "reply" && settled(now) && !ONE_VALUE.includes(after.category) ? undefined : now;
}

export function accept(points: Point[], change: Proposal): Point[] {
  const { after } = change;
  const now = replaced(points, change);
  const at = now ? points.indexOf(now) : -1;
  const next = [...points];
  const id = at >= 0 ? points[at].id : `${after.id}-${points.length}`;
  if (at >= 0) next[at] = { ...after, id };
  else next.push({ ...after, id });
  if (after.label !== "confirmed" || !ONE_VALUE.includes(after.category)) return next;
  // A settled deadline or budget also settles the other open answers about it.
  return next.filter((p) => p.id === id || p.category !== after.category || settled(p));
}

/** Missing points have no answer yet, so the change starts from nothing. */
export function changeOf(points: Point[], change: Proposal): Change {
  const now = replaced(points, change);
  const { category, statement, quote, answer_to } = change.after;
  return { category, before: now && now.label !== "missing" ? now.statement : null, after: statement, quote, answer_to };
}

// The same subjects as REQUIRED in backend/clarify/rules.py.
const ESSENTIALS: Category[] = ["pages", "features", "content", "deadline", "budget", "hosting", "approval", "done"];

/**
 * What must be clear before work starts. A subject with no point does not apply (a logo has no pages) or was removed
 * by the visitor, so it is left out. One open point keeps the whole subject open.
 */
export function readiness(points: Point[]): { category: Category; clear: boolean }[] {
  return ESSENTIALS.flatMap((category) => {
    const about = points.filter((p) => p.category === category && p.kind !== "exclusion");
    return about.length ? [{ category, clear: about.every(settled) }] : [];
  });
}

const line = (p: Point) => {
  const by = p.source === "added_by_you" ? " (added by us)" : "";
  const words = p.quote?.replace(/\s+/g, " ");
  const proof = !words ? "" : p.answer_to ? ` (you answered “${words}” to “${p.answer_to}”)` : ` (you wrote “${words}”)`;
  return `- ${p.statement}${by}${proof}`;
};

export function briefText(points: Point[]): string {
  const s = sections(points);
  const part = (title: string, rows: string[]) => (rows.length ? `${title}\n${rows.join("\n")}` : "");
  return [
    "PROJECT BRIEF (DRAFT)",
    part("GOAL", s.goal.map(line)),
    part("WHAT WILL BE MADE", s.deliverables.map(line)),
    part("AGREED DETAILS", s.details.map(line)),
    part("FROM THE CLIENT", s.client.map(line)),
    part("NOT INCLUDED", s.excluded.map(line)),
    part("TO BE CONFIRMED", s.open.map((p) => openLine(p))),
  ].filter(Boolean).join("\n\n");
}

/** An app has screens, not pages. The server says so in the point that it adds. */
export const subject = (p: Point) => (p.label === "missing" && /\bscreens\b/i.test(p.statement) ? "Screens" : CATEGORY_NAME[p.category]);

/** A friendly message that lets the client catch a mistake before the work starts. */
/** The subject and the point, without saying "Budget" twice or "Other" at all. */
export function named(p: Point): string {
  const name = subject(p);
  return p.category === "other" || p.statement.toLowerCase().startsWith(name.toLowerCase()) ? p.statement : `${name}: ${p.statement}`;
}

const VERBS: Record<string, string> = {
  will: "will", can: "can", must: "must", may: "may", should: "should", has: "have", is: "are", does: "do", sends: "send", provides: "provide",
  supplies: "supply", writes: "write", gives: "give", shares: "share", takes: "take", makes: "make", brings: "bring", approves: "approve", pays: "pay",
  buys: "buy", owns: "own", wants: "want", needs: "need", handles: "handle", uploads: "upload", updates: "update", edits: "edit", manages: "manage",
};
/** Our lines speak about the client. In a message to the client they must say "you". Other wording stays, such as "client portal". */
export const toClient = (statement: string) => statement
  .replace(/^(?:the )?client (\w+)/i, (all, verb: string) => (Object.hasOwn(VERBS, verb) ? `You ${VERBS[verb]}` : all))
  .replace(/^(?:the )?client['’]s\b/i, "Your")
  .replace(/\bthe client['’]s\b/gi, "your")
  .replace(/\bthe client(?=[.,;]|$)/gi, "you");

export function confirmText(points: Point[]): string {
  const s = sections(points);
  const rows = (list: Point[]) => list.map((p) => `- ${toClient(p.statement)}`);
  const part = (title: string, list: string[]) => (list.length ? `${title}\n${list.join("\n")}` : "");
  return [
    "Hi! Before I start, please check that I understood you correctly.",
    part("Goal:", rows(s.goal)),
    part("I will make:", rows(s.deliverables)),
    part("Details:", rows(s.details)),
    part("From you:", rows(s.client)),
    part("Not included:", rows(s.excluded)),
    part("Still open:", s.open.map((p) => (p.label === "missing" ? `- ${subject(p)}` : `- ${toClient(named(p))}`))),
    "Is anything wrong or missing? Please reply with any changes.",
  ].filter(Boolean).join("\n\n");
}

const openLine = (p: Point) =>
  p.label === "missing"
    ? `- ${subject(p)}: to be confirmed`
    : `- ${subject(p)}: to be confirmed (you wrote “${p.quote ?? p.statement}”)`;

export function checklistText(points: Point[], ticked: string[]): string {
  const s = sections(points);
  return [
    "DELIVERABLES",
    ...s.deliverables.map((p) => `[${ticked.includes(p.id) ? "x" : " "}] ${p.statement}`),
    ...s.open
      .filter((p) => p.kind === "deliverable" || p.category === "pages" || p.category === "features")
      .map((p) => `[ ] To be confirmed: ${p.statement}`),
  ].join("\n");
}

export function questionsText(questions: Question[]): string {
  const rows = questions.map((q, i) => {
    const options = q.options.map((o, n) => `   ${String.fromCharCode(97 + n)}) ${o}`).join("\n");
    return `${i + 1}. ${q.text}${options ? `\n${options}` : ""}`;
  });
  return `Hi! Before I start, a few quick questions:\n\n${rows.join("\n\n")}\n\nThank you!`;
}

/** The client agreed to extra work, so it goes into the brief. Words that were not clear are kept as the visitor's own line. */
export function addExtra({ verdict, after, before }: ScopeItem): Proposal {
  const point: Point = after.label === "confirmed" ? after
    : { ...after, label: "confirmed", source: "added_by_you", quote: null, spans: [], reason: null };
  return { id: after.id, before: verdict === "new" ? null : before, after: point, conflict: false };
}

/** A polite answer to the client: what is included, what is extra, and what it means for the price and the date. */
export function changeRequestText({ scope, decided, cost, extraTime }: Draft): string {
  const items = (scope?.items ?? []).filter((i) => decided[i.id] !== "added");
  const of = (...verdicts: ScopeItem["verdict"][]) => items.filter((i) => verdicts.includes(i.verdict));
  const name = (i: ScopeItem) => `- ${i.after.statement}`;
  const part = (title: string, rows: string[]) => (rows.length ? `${title}\n${rows.join("\n")}` : "");
  const extra = of("new", "changes", "unsure").length;
  return [
    "Hi! Thanks for your message. I compared it with the brief that we agreed on.",
    part("Already included:", of("agreed").map(name)),
    part("New, not in our brief yet:", of("new").map(name)),
    part("Different from our brief:", of("changes").map((i) => `${name(i)}${i.before ? ` (our brief says: ${i.before.statement})` : ""}`)),
    part("Please tell me more, because this may be extra work:", of("unsure").map(name)),
    part("Thanks, this settles an open point:", of("open").map(name)),
    extra ? [
      `Extra cost: ${cost.trim() || "to be confirmed"}`,
      `Effect on the date: ${extraTime.trim() || "to be confirmed"}`,
    ].join("\n") : "",
    extra ? "Shall I go ahead with the extra work? I will start on it after you say yes." : "",
  ].filter(Boolean).join("\n\n");
}
