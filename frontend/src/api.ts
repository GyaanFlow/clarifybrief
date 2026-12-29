import type { Analysis, BuilderTest, Person, Point, Question, ReplyResult, ScopeResult, VagueWord } from "./types";

// Empty when the backend serves this website itself.
// Render gives the backend's address without "https://".
const HOST: string = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
const BASE = !HOST || HOST.includes("://") ? HOST : `https://${HOST}`;

export class ApiError extends Error {
  retryable: boolean;
  requestId: string;
  vagueWords: VagueWord[];
  constructor(message: string, retryable: boolean, requestId = "", vagueWords: VagueWord[] = []) {
    super(message);
    this.retryable = retryable;
    this.requestId = requestId;
    this.vagueWords = vagueWords;
  }
}

const LIMIT = 120_000; // A stalled connection would otherwise wait for ever.
let current: AbortController | null = null;
/** Ends the request that is running. Only one runs at a time. */
export const stop = () => current?.abort();

async function post<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  let data;
  let late = false;
  const request = new AbortController();
  current = request;
  const timer = setTimeout(() => { late = true; request.abort(); }, LIMIT);
  try {
    response = await fetch(BASE + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: request.signal,
    });
    data = await response.json().catch((e) => { if (request.signal.aborted) throw e; return null; });
  } catch {
    if (late) throw new ApiError("No answer came for two minutes, so we stopped waiting. Your text is safe. Check your connection and try again.", true);
    throw new ApiError("We could not reach the server. Your text is safe. Check your connection and try again.", true);
  } finally {
    clearTimeout(timer);
  }
  if (response.ok && data) return data as T;
  const e = data?.error;
  throw new ApiError(
    e?.message ?? "The server did not answer properly. Your text is safe. Please try again.",
    e?.retryable ?? true,
    e?.request_id,
    e?.vague_words,
  );
}

/** `me` holds the names on the builder's side of a conversation, or null when the text is one message. */
type Me = string[] | null;
/** Who takes part, or nobody when the text is one message. Uses no AI. */
export const whoTalks = (message: string) => post<{ people: Person[] }>("/conversation", { message });
export const analyze = (message: string, me: Me) => post<Analysis>("/analyze", { message, me });
export const builderTest = (message: string, me: Me, points: Point[]) =>
  post<BuilderTest>("/builder-test", { message, me, points });
export const readReply = (message: string, me: Me, points: Point[], questions: Question[], reply: string) =>
  post<ReplyResult>("/reply", { message, me, points, questions, reply });
export const checkScope = (points: Point[], later: string) => post<ScopeResult>("/scope", { points, later });
export const wake = () => fetch(BASE + "/health").then((r) => r.ok);
