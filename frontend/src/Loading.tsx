// What the visitor sees while the AI works: the shape of the coming screen, and their own text being read.
import { type CSSProperties, useEffect, useState } from "react";

const after = (i: number) => ({ "--i": i }) as CSSProperties;

/** One grey line in the place of text. */
const Bone = ({ className }: { className: string }) => <span className={`bone block rounded ${className}`} />;

export function Working({ steps, stop }: { steps: string[]; stop: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((x) => Math.min(x + 1, steps.length - 1)), 3500);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <div className="flex items-center gap-4 rounded-xl bg-paper p-4 font-semibold">
      {/* A small page whose lines are being highlighted. */}
      <span aria-hidden="true" className="flex w-11 shrink-0 flex-col gap-1 rounded bg-card p-1.5 shadow-sheet">
        {["100%", "70%", "88%"].map((width, i) => (
          <span key={width} className="block h-1.5 bg-line" style={{ width }}>
            <span className="sweep block h-full bg-marker" style={{ animationDelay: `${i * 0.35}s` }} />
          </span>
        ))}
      </span>
      <p role="status" className="min-w-0 flex-1"><span key={n} className="rise inline-block">{steps[n]}</span></p>
      <button type="button" className="btn-text shrink-0 text-sm" onClick={stop}>Cancel</button>
    </div>
  );
}

/** The Review screen before its points arrive. No highlight is drawn on the message, because nothing is proved yet. */
export function ReviewLoading({ text, stop }: { text: string; stop: () => void }) {
  return (
    <section aria-labelledby="loading-title" className="wrap enter flex-1 py-6 sm:py-10">
      <h1 id="loading-title" className="title">Reading what your client said</h1>
      <div className="mt-5 max-w-xl [&>div]:bg-card [&>div]:shadow-sheet">
        <Working steps={["Reading the message", "Checking every quote against the message", "Checking what is missing", "Still working"]} stop={stop} />
      </div>
      <div className="mt-6 grid gap-x-8 gap-y-8 md:grid-cols-[5fr_6fr] lg:gap-x-12">
        <div className="min-w-0">
          <div className="card p-5 lg:p-7">
            <h2 className="text-xl font-bold">Client's message</h2>
            <div className="relative mt-4 max-h-[45vh] overflow-hidden">
              <p className="words text-xl leading-[1.75] break-words whitespace-pre-wrap">{text}</p>
              <span aria-hidden="true" className="scan" />
            </div>
          </div>
        </div>
        <div aria-hidden="true" className="min-w-0">
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => <div key={i} className="card px-3 pt-3 pb-4"><Bone className="h-7 w-8" /><Bone className="mt-2 h-3.5 w-4/5" /></div>)}
          </div>
          <div className="card mt-4 divide-y divide-line">
            {["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-1/3"].map((width) => (
              <div key={width} className="flex justify-between gap-3 px-5 py-4">
                <div className="flex-1"><Bone className="h-3 w-16" /><Bone className={`mt-2 h-5 ${width}`} /><Bone className="mt-2.5 h-4 w-1/2" /></div>
                <Bone className="h-6 w-24" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export const PlansLoading = () => (
  <div aria-hidden="true" className="divide-y divide-line">
    {[3, 5, 8].map((blocks) => (
      <div key={blocks} className="grid gap-x-5 gap-y-2 py-3 @lg:grid-cols-[8.5rem_1fr]">
        <div><Bone className="h-4 w-24" /><Bone className="mt-2 h-3.5" /></div>
        <div className="space-y-2"><Bone className="h-3.5 w-full" /><Bone className="h-3.5 w-11/12" /><Bone className="h-3.5 w-2/3" /></div>
      </div>
    ))}
  </div>
);

export const ChangesLoading = () => (
  <div aria-hidden="true" className="space-y-4">
    {[0, 1].map((i) => (
      <div key={i} className="card grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
        {["bg-paper", "ring-1 ring-line"].map((look) => (
          <div key={look} className={`rounded-lg p-3 ${look}`}><Bone className="h-3 w-24" /><Bone className="mt-2.5 h-5 w-4/5" /><Bone className="mt-3 h-6 w-24" /></div>
        ))}
      </div>
    ))}
  </div>
);

/** Three plans of growing size, before the Builder Test has run. */
export const PlansPicture = () => (
  <div aria-hidden="true" className="flex h-24 items-end gap-3 rounded-xl bg-paper px-5 pt-4">
    {[2, 4, 6].map((blocks, i) => (
      <span key={blocks} className="flex flex-1 flex-col-reverse gap-1">
        {Array.from({ length: blocks }, (_, n) => <span key={n} className="stack block h-2 rounded-[2px] bg-edge" style={after(i * 2 + n)} />)}
      </span>
    ))}
  </div>
);

/** A tick that draws itself. The words beside it always say the same. */
export const Tick = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-10 shrink-0">
    <circle cx="12" cy="12" r="12" className="pop fill-ok" />
    <path d="M7 12.5l3.5 3.5L17 9" pathLength="1" className="draw fill-none stroke-white stroke-[2.5]" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
