import type { Analysis, BuilderTest, Kind, Point, Proposal, Question, Span } from "./types";
import { CATEGORY_NAME } from "./types";

export const STEPS = ["Paste", "Review", "Brief", "Questions", "Reply"] as const;
export type Step = (typeof STEPS)[number];
export const MAX = 5000;

export interface Draft {
  step: Step;
  text: string;
  message: string; // The text that was analysed. `text` may have changed since.
  analysis: Analysis | null;
  points: Point[];
  questions: Question[];
  sent: Question[]; // As the client received them, so that "2. Yes" keeps its meaning after other answers are accepted.
  unused: Span[]; // Client words that no point covers, and that the visitor has not dealt with.
  dropped: string[]; // Questions the visitor removed, so that the Builder Test does not bring them back.
  showAll: boolean;
  ticked: string[];
  builder: BuilderTest | null;
  reply: string;
  proposals: Proposal[] | null;
  replyRejected: number;
}

export const EMPTY: Draft = {
  step: "Paste", text: "", message: "", analysis: null, points: [], questions: [], sent: [], unused: [], dropped: [], showAll: false, ticked: [],
  builder: null, reply: "", proposals: null, replyRejected: 0,
};

const KEY = "clarifybrief-draft-1";

export function load(): Draft {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

export function save(draft: Draft) {
  try {
    if (draft.text || draft.analysis) localStorage.setItem(KEY, JSON.stringify(draft));
    else localStorage.removeItem(KEY);
  } catch {
    // Private windows can block storage. The app still works, but the draft is not kept.
  }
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
const isOurs = (q: Question) => q.id.startsWith("q-unused-");

/** The Builder Test makes a new list. Keep what the visitor added, and leave out what the visitor removed. */
export function mergeQuestions(fresh: Question[], d: Draft): Question[] {
  return [...d.questions.filter(isOurs), ...fresh.filter((q) => !d.dropped.includes(q.id))].sort((a, b) => b.priority - a.priority);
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

export function accept(points: Point[], { before, after }: Proposal): Point[] {
  const at = before ? points.findIndex((p) => p.id === before.id) : -1;
  const next = [...points];
  const id = at >= 0 ? points[at].id : `${after.id}-${points.length}`;
  if (at >= 0) next[at] = { ...after, id };
  else next.push({ ...after, id });
  if (after.label !== "confirmed" || !ONE_VALUE.includes(after.category)) return next;
  // A settled deadline or budget also settles the other open answers about it.
  return next.filter((p) => p.id === id || p.category !== after.category || settled(p));
}

const line = (p: Point) => {
  const by = p.source === "added_by_you" ? " (added by us)" : "";
  return `- ${p.statement}${by}`;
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

const openLine = (p: Point) =>
  p.label === "missing"
    ? `- ${CATEGORY_NAME[p.category]}: to be confirmed`
    : `- ${CATEGORY_NAME[p.category]}: to be confirmed (you wrote “${p.quote ?? p.statement}”)`;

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
