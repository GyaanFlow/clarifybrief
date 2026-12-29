// The answer link carries the questions after "#", a part that browsers never send to a server.
import type { Question } from "./types";

export type Asked = Pick<Question, "text" | "options">;
export const MARK = "#answer=";
export const MAX_QUESTIONS = 12;
export const MAX_ANSWER = 350; // Twelve full answers still fit in one reply of 5,000 characters.
const VERSION = "1.";
const MAX_LINK = 8_000;
const MAX_UNPACKED = 20_000;

/** The link, or null when the questions do not fit or the browser is too old. */
export async function makeLink(questions: Question[], page: string): Promise<string | null> {
  if (!questions.length || questions.length > MAX_QUESTIONS || typeof CompressionStream === "undefined") return null;
  const json = JSON.stringify(questions.map((q) => [q.text, q.options]));
  const packed = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer();
  const base64 = btoa(String.fromCharCode(...new Uint8Array(packed)));
  const hash = `${MARK}${VERSION}${base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
  // Never hand out a link that the client could not open.
  return (page + hash).length <= MAX_LINK && (await readLink(hash)) ? page + hash : null;
}

/** Anyone can write a link, so everything in it is checked. Null means that it is damaged. */
export async function readLink(hash: string): Promise<Asked[] | null> {
  try {
    if (!hash.startsWith(MARK + VERSION) || hash.length > MAX_LINK) return null;
    // A chat app can take the full stop or bracket after a link as part of it.
    const base64 = hash.slice((MARK + VERSION).length).replace(/[^\w-]+$/, "").replaceAll("-", "+").replaceAll("_", "/");
    const packed = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const text = new TextDecoder("utf-8", { fatal: true });
    let json = "";
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_UNPACKED) { await reader.cancel(); return null; } // A tiny link can unpack to a huge text.
      json += text.decode(value, { stream: true });
    }
    const rows: unknown = JSON.parse(json + text.decode());
    if (!Array.isArray(rows) || !rows.length || rows.length > MAX_QUESTIONS) return null;
    const asked = rows.map((row) => {
      const [words, options] = row as [unknown, unknown];
      const good = typeof words === "string" && words.trim() && words.length <= 600 && Array.isArray(options)
        && options.length <= 8 && options.every((o) => typeof o === "string" && o.trim() && o.length <= MAX_ANSWER);
      if (!good) throw new Error("damaged");
      return { text: words, options: [...new Set(options as string[])] };
    });
    return asked;
  } catch {
    return null;
  }
}

/** Only numbers and answers. Our question text must not come back as the client's words. */
export const answersText = (answers: string[]) =>
  answers.map((a, i) => [i + 1, a.replace(/\s+/g, " ").trim()] as const).filter(([, a]) => a).map(([n, a]) => `${n}. ${a}`).join("\n");
