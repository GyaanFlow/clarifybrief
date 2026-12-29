// One invented conversation, recorded from the real AI by scripts/record_example.py. Never edited by hand.
import { type Draft, EMPTY } from "./draft";
import recording from "./example.json";
import type { Analysis, BuilderTest, Question, ReplyResult } from "./types";

interface Example {
  recorded_on: string;
  message: string;
  analysis: Analysis;
  builder: BuilderTest;
  sent: Question[]; // The questions that the recorded reply answers.
  reply_text: string;
  reply: ReplyResult;
}

export const EXAMPLE = recording as unknown as Example;

export const recordedOn = new Date(`${EXAMPLE.recorded_on}T00:00:00Z`)
  .toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const exampleDraft = (): Draft => ({
  ...EMPTY, step: "Review", text: EXAMPLE.message, message: EXAMPLE.message, analysis: EXAMPLE.analysis,
  points: EXAMPLE.analysis.points, questions: EXAMPLE.analysis.questions, unused: EXAMPLE.analysis.unused ?? [],
  sent: EXAMPLE.sent, reply: EXAMPLE.reply_text,
});
