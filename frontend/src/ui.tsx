import { type ReactNode, useEffect, useRef, useState } from "react";
import type { ApiError } from "./api";
import type { ModelUse, Point } from "./types";

export const Brand = () => (
  <p className="text-xl font-bold tracking-tight">Clarify<span className="rounded-sm bg-marker px-0.5 text-ink">Brief</span></p>
);

export function Badge({ point }: { point: Pick<Point, "label" | "source"> }) {
  const [symbol, word, look] =
    point.source === "added_by_you"
      ? ["✎", "Added by you", "border-ink bg-white text-ink"]
      : {
          confirmed: ["✓", "Confirmed", "border-transparent bg-ok-bg text-ok"],
          unclear: ["?", "Unclear", "border-transparent bg-ask-bg text-ask"],
          missing: ["!", "Missing", "border-transparent bg-gap-bg text-gap"],
        }[point.label];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-sm leading-tight font-semibold ${look}`}>
      <span aria-hidden="true">{symbol}</span>
      {word}
    </span>
  );
}

/** The client's exact words. A bare "Yes" is shown with the question that it answers. */
export const Quote = ({ of: { quote, answer_to } }: { of: { quote: string | null; answer_to?: string | null } }) =>
  quote ? <><span className="quote">“{quote}”</span>{answer_to && <span className="text-soft"> in answer to: {answer_to}</span>}</> : null;

interface CopyProps { text: string; children: ReactNode; say: (s: string) => void; copied?: () => void; plain?: boolean }

export function CopyButton({ text, children, say, copied, plain }: CopyProps) {
  const [state, setState] = useState<"" | "copied" | "blocked">("");
  async function copy() {
    copied?.(); // Also when copying is blocked, because the visitor then copies the text by hand.
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      say("Copied");
      setTimeout(() => setState(""), 2500);
    } catch {
      setState("blocked");
      say("Your browser blocked copying. The text is shown below, so you can copy it yourself.");
    }
  }
  return (
    <>
      <button className={plain ? "btn-plain" : "btn-main"} onClick={copy}>{state === "copied" ? "✓ Copied" : children}</button>
      {state === "blocked" && (
        <textarea className="field mt-2 h-40" readOnly value={text} aria-label="Text to copy" onFocus={(e) => e.target.select()} />
      )}
    </>
  );
}

/** Stays until the next change or until it is closed. Timed pop-ups vanish before some people can reach them. */
export function UndoBar({ what, undo, close }: { what: string; undo: () => void; close: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  // The button that was pressed is gone, so keyboard users continue here.
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <div className="on-ink sticky top-16 z-10 my-3 flex items-center gap-1 rounded-lg bg-ink py-1 pr-1 pl-4 text-white shadow-sheet sm:top-18">
      <p className="min-w-0 flex-1 truncate">Removed: {what}</p>
      <button ref={button} className="btn-text enabled:hover:bg-ink-2 enabled:hover:decoration-white" onClick={undo}>Undo</button>
      <button className="btn-text no-underline enabled:hover:bg-ink-2" onClick={close} aria-label="Close this message">✕</button>
    </div>
  );
}

export function ErrorBox({ error, retry, openExample }: { error: ApiError; retry: () => void; openExample?: () => void }) {
  return (
    <div role="alert" className="rounded-xl bg-gap-bg p-4">
      <p className="font-semibold text-gap">{error.message}</p>
      {error.vagueWords.length > 0 && (
        <p className="mt-2">
          Our own word check still works. It found words that need a question:{" "}
          {error.vagueWords.map((v, i) => <span key={i}>{i > 0 && ", "}<mark className="quote">{v.word}</mark></span>)}.
          Everything else is still to be confirmed.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {error.retryable && <button className="btn-plain mt-3" onClick={retry}>Try again</button>}
        {openExample && <button className="btn-plain mt-3" onClick={openExample}>See a finished example</button>}
      </div>
      {error.requestId && <p className="mt-2 text-sm text-soft">Reference: {error.requestId}</p>}
    </div>
  );
}

export function Working({ steps }: { steps: string[] }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((x) => Math.min(x + 1, steps.length - 1)), 3500);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <p role="status" className="flex items-center gap-4 rounded-xl bg-paper p-4 font-semibold">
      {/* A small page whose lines are being highlighted. */}
      <span aria-hidden="true" className="flex w-11 shrink-0 flex-col gap-1 rounded bg-card p-1.5 shadow-sheet">
        {["100%", "70%", "88%"].map((width, i) => (
          <span key={width} className="block h-1.5 bg-line" style={{ width }}>
            <span className="sweep block h-full bg-marker" style={{ animationDelay: `${i * 0.35}s` }} />
          </span>
        ))}
      </span>
      {steps[n]}
    </p>
  );
}

const nice = (model: string) =>
  model.replace(/^claude-/, "").replace(/-(\d+)-(\d+).*$/, " $1.$2").replace(/^./, (c) => c.toUpperCase());

export function AiWork({ calls }: { calls: ModelUse[] }) {
  if (!calls.length) return null;
  const total = calls.reduce((sum, c) => sum + c.input_tokens + c.output_tokens, 0);
  return (
    <details className="text-sm text-soft">
      <summary className="min-h-6 cursor-pointer font-semibold">
        How the AI worked: {calls.length} {calls.length === 1 ? "call" : "calls"}, {total.toLocaleString()} tokens
      </summary>
      <p className="mt-2">
        The smallest Claude model answers first. A larger one is used only when our checks find a problem.
      </p>
      <ul className="mt-2 space-y-1">
        {calls.map((c, i) => (
          <li key={i}>
            {c.job}: {nice(c.model)}, {(c.input_tokens + c.output_tokens).toLocaleString()} tokens
            {c.result !== "used" && ` (${c.result.replace(/^ai_/, "").replace("_", " ")}, so not used)`}
          </li>
        ))}
      </ul>
    </details>
  );
}
