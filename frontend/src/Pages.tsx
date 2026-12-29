// The pages about the project. Their addresses are after "#/", so they work on any host and never interrupt a draft.
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { TEAM } from "./team";
import { Badge } from "./ui";

export const REPO = "https://github.com/GyaanFlow/clarifybrief";
const doc = (file: string) => `${REPO}/blob/main/docs/${file}`;
export const PAGES = {
  drafts: { title: "Your drafts", about: "Save each client's draft, and change between them" },
  how: { title: "How it works", about: "The five steps, and how a label is decided" },
  team: { title: "Team", about: "The people behind ClarifyBrief" },
  privacy: { title: "Privacy", about: "Where a message goes, and for how long" },
} as const;
export type Page = keyof typeof PAGES | "lost";

function read(): Page | null {
  const name = /^#\/(.+)$/.exec(location.hash)?.[1];
  return !name ? null : Object.hasOwn(PAGES, name) ? (name as Page) : "lost";
}

/** The open page, and a way back to the draft. The browser's own Back button works too. */
export function usePage(): [Page | null, (state: unknown) => void] {
  const [page, setPage] = useState(read);
  useEffect(() => {
    const change = () => setPage(read());
    addEventListener("popstate", change);
    addEventListener("hashchange", change);
    return () => { removeEventListener("popstate", change); removeEventListener("hashchange", change); };
  }, []);
  const leave = useCallback((state: unknown) => {
    if (!location.hash.startsWith("#/")) return;
    history.pushState(state, "", location.pathname + location.search);
    setPage(null);
  }, []);
  return [page, leave];
}

export const Out = ({ to, children, className = "link" }: { to: string; children: ReactNode; className?: string }) => (
  <a href={to} target="_blank" rel="noreferrer" className={className}>{children}<span className="sr-only"> (opens in a new tab)</span></a>
);

const pageLinks = Object.entries(PAGES);

export function Menu() {
  const close = () => document.getElementById("menu")?.hidePopover?.();
  const row = "block rounded-lg px-3 py-2.5 transition-colors hover:bg-paper";
  return (
    <>
      <button popoverTarget="menu" aria-label="Menu" className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg px-2 font-semibold text-mist transition-colors hover:bg-ink-2 hover:text-white">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg><span className="hidden lg:inline">Menu</span>
      </button>
      <nav id="menu" popover="auto" aria-label="About ClarifyBrief" className="menu off-ink card text-ink">
        <ul>
          {pageLinks.map(([name, { title, about }]) => (
            <li key={name}>
              <a href={`#/${name}`} onClick={close} className={row}><span className="block font-semibold">{title}</span><span className="block text-sm text-soft">{about}</span></a>
            </li>
          ))}
        </ul>
        <ul className="mt-2 border-t border-line pt-2">
          <li><Out to={`${REPO}/tree/main/docs`} className={`${row} font-semibold`}>Documentation</Out></li>
          <li><Out to={REPO} className={`${row} font-semibold`}>Source code on GitHub</Out></li>
          <li><Out to={`${REPO}/issues/new/choose`} className={`${row} font-semibold`}>Report a problem</Out></li>
        </ul>
      </nav>
    </>
  );
}

export const Footer = () => (
  <footer className="wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-5 text-sm text-soft print:hidden">
    <p>The AI suggests. Our code checks every quote. You decide what to send. Made for the CodeOfDuty Hackathon.</p>
    <nav aria-label="More about ClarifyBrief">
      <ul className="-mx-2 flex flex-wrap">
        {pageLinks.map(([name, { title }]) => <li key={name}><a href={`#/${name}`} className="btn-text">{title}</a></li>)}
        <li><Out to={`${REPO}/tree/main/docs`} className="btn-text">Docs</Out></li>
        <li><Out to={REPO} className="btn-text">Source code</Out></li>
      </ul>
    </nav>
  </footer>
);

interface Props { page: Page; start: () => void; example: (() => void) | null }

export function InfoPage({ page, start, example }: Props) {
  const actions = (
    <div className="mt-6 flex flex-wrap gap-3">
      <button className="btn-main" onClick={start}>Go to the app</button>
      {example && <button className="btn-plain" onClick={example}>See a finished example</button>}
    </div>
  );
  if (page === "how") return <How actions={actions} />;
  if (page === "team") return <Team />;
  if (page === "privacy") return <Privacy />;
  return (
    <section aria-labelledby="page-title" className="max-w-2xl">
      <h1 id="page-title" className="title">This page does not exist</h1>
      <p className="mt-3 text-lg text-soft">The address may be old or incomplete. Your draft is safe.</p>
      {actions}
    </section>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-12"><h2 className="text-2xl font-bold">{title}</h2>{children}</section>
);

const STEP_TEXT = [
  ["Paste", "Paste one message from your client, or a whole chat or email thread. English, Hindi and Hinglish work."],
  ["Review", "Every point is Confirmed, Unclear or Missing, with the client's own words beside it."],
  ["Brief", "Edit the brief, then copy it, print it or save it as a Word file. Your own lines are marked as yours."],
  ["Questions", "Send the questions that matter most, or a link where the client can tap the answers."],
  ["Reply", "Paste the reply. You accept or reject each change, and a contradiction is shown to you. For later requests, Scope Guard shows what is extra work."],
];
const CHECKS = [
  ["Is the quote really in the message?", "If not, the suggestion is rejected."],
  ["Do the numbers, dates and currency match the quote?", "If not, the point is Unclear."],
  ["Is it free of vague words, doubts and conditions?", "If not, the point is Unclear."],
  ["Does a second AI check agree?", "It can lower a label, but never raise one."],
];
const RESULTS = [["98.3%", "of clear facts were Confirmed"], ["92.9%", "of checks found nothing wrongly Confirmed"], ["100%", "of doubts were shown as Unclear"]];
const FAQ = [
  ["Can the AI still be wrong?", "Yes. A real quote can be misread, so the quote always stays beside its point. Check the draft before you send it."],
  ["What is the Builder Test?", "Claude plans the smallest, a typical and the fullest project that the client's words allow. Our code compares the plans, and each difference becomes a question."],
  ["What is Scope Guard?", "It compares a later message with the brief. Each request is already in the brief, different from it, or new. If the AI is not sure, it says so, and you can copy a change request with your own price."],
  ["Can I paste a whole chat?", "Yes: a WhatsApp chat, a chat with names or an email thread. You choose which person is you, and only the client's words count as proof."],
  ["Can I work on several clients at once?", "Yes. Under “Your drafts”, save the open draft and start a new one. Open the first one again when that client answers. Drafts are saved only in this browser, so they do not follow you to another device."],
  ["What does my client see?", "Only the questions, on a page that needs no account. Their answers stay in their own browser until they copy or share them, so a reload loses nothing."],
  ["Which languages work?", "English, Hindi and Hinglish. The brief and the questions are written in English, and the client's own words stay as they are. For other languages you see a warning."],
  ["Why was I asked to wait a few minutes?", "The number of requests is limited, so that the app stays available for everyone. Your text is kept while you wait."],
];

const DOCS = [
  ["Architecture", "The parts, how a request travels, and why we built it this way", "ARCHITECTURE.md"],
  ["AI quality", "How the AI is checked and measured, and which mistakes remain", "AI_QUALITY.md"],
  ["Design", "The look, the research behind it, and speed on a slow phone", "DESIGN.md"],
  ["Demo script", "Show the project to someone in five minutes", "DEMO.md"],
  ["API", "The routes, limits and error codes", "API.md"],
  ["Development", "Set up your computer, run the project and test it", "DEVELOPMENT.md"],
];

const How = ({ actions }: { actions: ReactNode }) => (
  <section aria-labelledby="page-title">
    <h1 id="page-title" className="title">How ClarifyBrief works</h1>
    <p className="mt-3 max-w-2xl text-lg text-soft">It turns a client's message into a brief that separates what the client said from what nobody has decided yet.</p>
    {actions}
    <Part title="Five steps">
      <ol className="card mt-4 divide-y divide-line">
        {STEP_TEXT.map(([name, text], i) => (
          <li key={name} className="grid gap-x-6 gap-y-1 px-4 py-4 sm:grid-cols-[9rem_1fr] sm:px-6">
            <span className="text-lg font-semibold">{i + 1}. {name}</span><span>{text}</span>
          </li>
        ))}
      </ol>
    </Part>
    <Part title="How a point becomes Confirmed">
      <p className="mt-2 max-w-2xl text-soft">The AI may suggest a point, but only our code can confirm it. Each suggestion must pass every check.</p>
      <ol className="mt-4 grid gap-4 sm:grid-cols-2">
        {CHECKS.map(([question, otherwise]) => (
          <li key={question} className="card p-4 sm:p-5"><span className="block text-lg leading-snug font-semibold">{question}</span><span className="mt-1 block text-soft">{otherwise}</span></li>
        ))}
      </ol>
      <p className="mt-4 flex flex-wrap items-center gap-2"><Badge point={{ label: "missing", source: "request" }} /> comes from a fixed list of subjects that a brief needs, such as budget and deadline.</p>
      <p className="mt-1"><Out className="link inline-block py-2" to={doc("AI_QUALITY.md#-how-an-answer-is-checked")}>Read every check in detail</Out></p>
    </Part>
    <Part title="Measured with the real AI">
      <dl className="mt-4 grid gap-4 sm:grid-cols-3">
        {RESULTS.map(([value, what]) => (
          <div key={what} className="card flex flex-col-reverse justify-end p-4 sm:p-5"><dt className="text-soft">{what}</dt><dd className="text-4xl font-bold tabular-nums">{value}</dd></div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-soft">
        From 10 invented English messages that we never tuned on, tested three times each on 29 December 2026. The set is small, so 100% does not mean free of errors.{" "}
        <Out className="link inline-block py-2" to={doc("AI_QUALITY.md")}>Read the method and all results</Out>
      </p>
    </Part>
    <Part title="Common questions">
      <div className="card mt-4 divide-y divide-line">
        {FAQ.map(([question, answer]) => (
          <details key={question} className="group px-4 sm:px-6">
            <summary className="flex min-h-13 list-none items-center justify-between gap-4 py-3 text-lg leading-snug font-semibold [&::-webkit-details-marker]:hidden">
              {question}
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-current stroke-2 transition-transform group-open:rotate-180" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
            </summary>
            <p className="max-w-2xl pb-4">{answer}</p>
          </details>
        ))}
      </div>
    </Part>
    <Part title="Documentation">
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {DOCS.map(([title, about, file]) => (
          <li key={file}>
            <Out to={doc(file)} className="card block h-full p-4 transition-shadow hover:ring-2 hover:ring-ink sm:p-5"><span className="block text-lg font-semibold underline decoration-edge underline-offset-4">{title}</span><span className="mt-1 block text-soft">{about}</span></Out>
          </li>
        ))}
      </ul>
    </Part>
  </section>
);

const Team = () => (
  <section aria-labelledby="page-title">
    <h1 id="page-title" className="title">The team</h1>
    <p className="mt-3 max-w-2xl text-lg text-soft">Four people who made ClarifyBrief for the CodeOfDuty Hackathon.</p>
    <ul className="mt-6 grid gap-4 sm:grid-cols-2">
      {TEAM.map((m) => (
        <li key={m.name} className="card flex flex-col p-4 sm:p-6">
          <div className="flex items-center gap-4">
            <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-ink text-xl font-bold text-white">{m.name.split(" ").map((x) => x[0]).join("")}</span>
            <div className="min-w-0">
              <h2 className="text-xl leading-tight font-bold">{m.name}</h2>
              <p className="mt-0.5 font-semibold">{m.leader && "Team leader, "}{m.role}</p>
              {m.about && <p className="text-sm text-soft">{m.about}</p>}
            </div>
          </div>
          <p className="mt-4"><span className="block text-sm text-soft">Responsible for</span>{m.area}</p>
          {m.links && (
            <ul className="mt-auto flex flex-wrap gap-2 pt-4">
              {m.links.map((l) => <li key={l.label}><Out to={l.url} className="btn-plain">{l.label}<span className="sr-only"> profile of {m.name}</span></Out></li>)}
            </ul>
          )}
        </li>
      ))}
    </ul>
    <Part title="Made with">
      <dl className="card mt-4 divide-y divide-line">
        {[
          ["Website", "React, TypeScript, Vite, Tailwind CSS and docx"],
          ["Backend", "Python, FastAPI and Pydantic"],
          ["AI in the app", "Claude, by Anthropic"],
          ["AI help", "Claude also helped research the project and write the code, tests and documentation"],
          ["Typefaces", "Bricolage Grotesque and Newsreader, both open fonts"],
        ].map(([what, text]) => (
          <div key={what} className="grid gap-x-6 px-4 py-3.5 sm:grid-cols-[9rem_1fr] sm:px-6"><dt className="font-semibold">{what}</dt><dd>{text}</dd></div>
        ))}
      </dl>
      <p className="mt-4">The code is open, under the MIT licence. <Out className="link inline-block py-2" to={REPO}>See it on GitHub</Out></p>
    </Part>
  </section>
);

const DATA = [
  ["The message and the reply", "They go to our server, then to Claude with email addresses and phone numbers hidden.", "Our server does not store or log them. Anthropic says it normally deletes them within 30 days and does not train on them by default."],
  ["Your drafts", "They stay in your browser, one for each client.", "Until you delete them under “Your drafts” or clear your browser's data."],
  ["Questions in an answer link", "They are inside the link itself, in a part that browsers do not send to a server.", "As long as someone has the link."],
  ["Your client's answers", "They stay in your client's own browser, until your client copies or shares them.", "Until your client deletes them on that page, or opens an answer link 30 days later."],
  ["Technical records", "Our server and its host keep a random request number, the route, the status and the time taken. For AI calls, also the model and the number of tokens.", "Set by the host, which may also keep its own access logs."],
  ["Your network address", "It is in our server's memory, to limit the number of requests.", "Until the server restarts at the latest."],
];

const Privacy = () => (
  <section aria-labelledby="page-title">
    <h1 id="page-title" className="title">Privacy</h1>
    <p className="mt-3 max-w-2xl text-lg text-soft">There are no accounts and no database. This is what happens to each piece of data.</p>
    <ul className="card mt-6 divide-y divide-line">
      {DATA.map(([what, where, how]) => (
        <li key={what} className="grid gap-x-8 gap-y-2 px-4 py-5 sm:px-6 md:grid-cols-[13rem_1fr_1fr]">
          <h2 className="text-lg leading-snug font-semibold">{what}</h2>
          <p><span className="block text-sm text-soft">Where it goes</span>{where}</p>
          <p><span className="block text-sm text-soft">How long it stays</span>{how}</p>
        </li>
      ))}
    </ul>
    <Part title="Keep in mind">
      <ul className="mt-3 max-w-2xl list-disc space-y-2 pl-5">
        <li>Names and other details are not hidden. Only email addresses and phone numbers are, and an unusual format can be missed. Do not paste secrets.</li>
        <li>Anyone with an answer link can read its questions, including your client's words in them.</li>
        <li>The saved example is an invented conversation. It makes no AI calls.</li>
      </ul>
    </Part>
    <p className="mt-8"><Out className="link inline-block py-2" to={`${REPO}/blob/main/PRIVACY.md`}>Read the full privacy document</Out></p>
    <p><Out className="link inline-block py-2" to={`${REPO}/blob/main/SECURITY.md`}>How to report a privacy or security problem</Out></p>
  </section>
);
