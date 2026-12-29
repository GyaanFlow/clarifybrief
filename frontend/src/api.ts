import type { Analysis, BuilderTest, Point, Question, ReplyResult, VagueWord } from "./types";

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

async function post<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("We could not reach the server. Your text is safe. Check your connection and try again.", true);
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data as T;
  const e = data?.error;
  throw new ApiError(
    e?.message ?? "The server did not answer properly. Your text is safe. Please try again.",
    e?.retryable ?? true,
    e?.request_id,
    e?.vague_words,
  );
}

export const analyze = (message: string) => post<Analysis>("/analyze", { message });
export const builderTest = (message: string, points: Point[]) =>
  post<BuilderTest>("/builder-test", { message, points });
export const readReply = (message: string, points: Point[], questions: Question[], reply: string) =>
  post<ReplyResult>("/reply", { message, points, questions, reply });
export const wake = () => fetch(BASE + "/health").then((r) => r.ok);
