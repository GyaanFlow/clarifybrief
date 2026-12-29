// The brief as a printed page (or PDF) and as a Word file. Both use the same content as "Copy brief".
import { type Draft, named, sections } from "./draft";
import { type Point } from "./types";

interface Line { text: string; quote: string; asked: string; note: string; tick?: boolean }
interface Part { title: string; lines: Line[] }

export const TITLE = "Project brief (DRAFT)";
const NOTE = "Quoted words are the client's own. Everything under “To be confirmed” is still open.";
const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function outline({ points, ticked }: Pick<Draft, "points" | "ticked">): Part[] {
  const s = sections(points);
  const line = (p: Point): Line => ({ text: p.statement, quote: p.quote ?? "", asked: p.answer_to ? ` in answer to: ${p.answer_to}` : "", note: p.source === "added_by_you" ? "added by us" : "" });
  const open = (p: Point): Line => ({ ...line(p), text: named(p), note: "" });
  return [
    { title: "Goal", lines: s.goal.map(line) },
    { title: "Deliverables checklist", lines: s.deliverables.map((p) => ({ ...line(p), tick: ticked.includes(p.id) })) },
    { title: "Agreed details", lines: s.details.map(line) },
    { title: "From the client", lines: s.client.map(line) },
    { title: "Not included", lines: s.excluded.map(line) },
    { title: "To be confirmed", lines: s.open.map(open) },
  ].filter((part) => part.lines.length);
}

/** Shown only on paper, in place of the page with its menus and buttons. */
export function PrintedBrief({ draft }: { draft: Draft }) {
  return (
    <article className="hidden print:block" aria-hidden="true">
      <h1 className="text-2xl font-bold">{TITLE}</h1>
      <p className="mt-1 text-sm">{today()}. {NOTE}</p>
      {outline(draft).map((part) => (
        <section key={part.title} className="mt-5">
          <h2 className="break-after-avoid border-b border-ink text-lg font-bold">{part.title}</h2>
          <ul className="mt-1">
            {part.lines.map((l, i) => (
              <li key={i} className="break-inside-avoid py-1 break-words">
                {l.tick === undefined ? "•" : l.tick ? "☑" : "☐"} {l.text}{l.note && ` (${l.note})`}
                {l.quote && <span className="block pl-5 text-sm italic">“{l.quote}”{l.asked}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

/** The visitor's own name for the draft tells several clients' files apart. */
const fileName = (name: string) => `${name.trim().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "project"}-brief.docx`;

export async function downloadWord(draft: Draft) {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx"); // Loaded only when it is needed.
  const parts = outline(draft).flatMap((part) => [
    new Paragraph({ text: part.title, heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 280, after: 80 } }),
    ...part.lines.map((l) => {
      const mark = l.tick === undefined ? "• " : l.tick ? "☑ " : "☐ ";
      return new Paragraph({
        spacing: { after: 80 },
        indent: { left: 280, hanging: 280 },
        keepLines: true,
        children: [
          new TextRun(mark + l.text + (l.note && ` (${l.note})`)),
          ...(l.quote ? [new TextRun({ text: `“${l.quote.replace(/\s+/g, " ")}”${l.asked}`, italics: true, break: 1 })] : []),
        ],
      });
    }),
  ]);
  const file = new Document({
    title: TITLE,
    creator: "ClarifyBrief",
    sections: [{ children: [
      new Paragraph({ text: TITLE, heading: HeadingLevel.HEADING_1 }),
      new Paragraph({ text: `${today()}. ${NOTE}`, spacing: { after: 120 } }),
      ...parts,
    ] }],
  });
  const url = URL.createObjectURL(await Packer.toBlob(file));
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName(draft.name) });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
