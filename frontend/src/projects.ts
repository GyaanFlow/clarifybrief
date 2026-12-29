// Several drafts, one for each client. Everything stays in this browser: one entry in localStorage for each saved draft.
import { type Draft, EMPTY } from "./draft";

export interface Project { id: string; at: string; draft: Draft }

const PREFIX = "clarifybrief-project-1-";

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Saves a draft under its id. False means that the browser refused, so the draft must not be replaced on the screen. */
export function keep(draft: Draft): boolean {
  if (!draft.id) return false;
  try {
    const old = localStorage.getItem(PREFIX + draft.id);
    const text = JSON.stringify(draft);
    // Only opening a draft does not make it newer.
    if (old && JSON.stringify(JSON.parse(old).draft) === text) return true;
    localStorage.setItem(PREFIX + draft.id, JSON.stringify({ at: new Date().toISOString(), draft }));
    return true;
  } catch {
    return false; // Storage is full or blocked.
  }
}

export function forget(id: string) {
  try {
    if (id) localStorage.removeItem(PREFIX + id);
  } catch {
    // Storage is blocked, so nothing was saved.
  }
}

/** The newest first. Read from the browser each time, because another tab may have changed it. */
export function projects(): Project[] {
  const found: Project[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      try {
        const { at, draft } = JSON.parse(localStorage.getItem(key)!);
        if (typeof at !== "string" || typeof draft?.text !== "string" || !Array.isArray(draft.points)) continue;
        const id = key.slice(PREFIX.length);
        found.push({ id, at, draft: { ...EMPTY, ...draft, id } });
      } catch {
        // One damaged entry must not hide the others.
      }
    }
  } catch {
    // Storage is blocked.
  }
  return found.sort((a, b) => b.at.localeCompare(a.at));
}

export const isBlank = (d: Draft) => !d.text.trim() && !d.analysis;

/** The visitor's own name, or else the goal, or else the first words of the message. */
export function nameOf(d: Draft): string {
  const goal = d.points.find((p) => p.category === "goal" && p.label === "confirmed")?.statement;
  const words = (d.name.trim() || goal || d.text).replace(/\s+/g, " ").trim();
  return !words ? "New draft" : words.length > 60 ? `${words.slice(0, 59).trimEnd()}…` : words;
}

/** Where the work with this client stands. */
export function stateOf(d: Draft): string {
  if (!d.points.length) return "Not checked yet";
  const open = d.points.filter((p) => p.label !== "confirmed").length;
  const left = open ? `${open} ${open === 1 ? "point" : "points"} still open` : "Everything is clear";
  if (d.proposals?.length) return `Reply read, ${d.proposals.length} ${d.proposals.length === 1 ? "change" : "changes"} to decide`;
  if (d.sent.length && !d.proposals && !d.changes.length) return `Questions sent, waiting for the reply. ${left}`;
  return left;
}
