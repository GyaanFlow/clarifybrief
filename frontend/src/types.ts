export type Label = "confirmed" | "unclear" | "missing";
export type Source = "request" | "reply" | "added_by_you";
export type Kind = "deliverable" | "client_task" | "exclusion" | "detail";
export type Category =
  | "goal" | "audience" | "pages" | "features" | "content" | "style" | "start_date" | "deadline"
  | "budget" | "hosting" | "approval" | "done" | "other";

export interface Span { start: number; end: number }

export interface Point {
  id: string;
  category: Category;
  kind: Kind;
  statement: string;
  quote: string | null;
  spans: Span[];
  label: Label;
  source: Source;
  reason: string | null;
  answer_to?: string | null; // The question, when the quote is only a short answer such as "Yes".
  // Only in a pasted conversation.
  said_by?: string | null;
  said_at?: string | null;
  earlier?: string[]; // What the same person said before a later message changed it.
}

export interface VagueWord extends Span { word: string; category: Category }

export interface Question {
  id: string;
  text: string;
  options: string[];
  why: string;
  priority: number;
  from_builder_test: boolean;
}

export interface ModelUse {
  job: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  result: string;
}

export interface Analysis {
  points: Point[];
  vague_words: VagueWord[];
  questions: Question[];
  unused?: Span[]; // Missing in drafts saved by an older version.
  background?: Span[]; // The part of `unused` that the AI read as background. Missing in older drafts and in the saved example.
  quotes_found: number;
  rejected: number;
  meaning_checked: boolean;
  notice: string | null;
  ai_calls: ModelUse[];
}

export interface Plan { size: string; summary: string; page_count: number | null; decisions: string[] }

export interface Difference {
  key: string;
  label: string;
  smallest: string;
  typical: string;
  fullest: string;
  result: string;
}

export interface BuilderTest {
  plans: Plan[];
  differences: Difference[];
  questions: Question[];
  ai_calls: ModelUse[];
}

/** Someone who takes part in a pasted conversation. */
export interface Person { name: string; messages: number; sample: string }

export type Verdict = "agreed" | "changes" | "new" | "open" | "unsure";
export interface ScopeItem { id: string; verdict: Verdict; before: Point | null; after: Point }
export interface ScopeResult { items: ScopeItem[]; unused: Span[]; rejected: number; ai_calls: ModelUse[] }

export interface Proposal { id: string; before: Point | null; after: Point; conflict: boolean }

export interface ReplyResult {
  proposals: Proposal[];
  rejected: number;
  meaning_checked: boolean;
  ai_calls: ModelUse[];
}

export const CATEGORY_NAME: Record<Category, string> = {
  goal: "Goal",
  audience: "Audience",
  pages: "Pages",
  features: "Features",
  content: "Content",
  style: "Style",
  start_date: "Start",
  deadline: "Deadline",
  budget: "Budget",
  hosting: "Hosting",
  approval: "Approval",
  done: "Definition of done",
  other: "Other",
};
