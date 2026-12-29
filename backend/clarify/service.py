"""The three jobs of the product, without any web code."""

import asyncio

from . import conversation, quality, rules
from .ai import AiUnavailable, Claude
from .builder import SIZES, compare
from .models import (
    AnalyzeResponse, BuilderResponse, Label, ModelUse, Point, Proposal, Question, ReplyResponse, Source,
)  # fmt: skip
from .questions import is_about, merge, questions_for, repeated_in
from .text import mask_contacts, sentence_around, without_list_numbers
from .words import find_vague

NOT_SUPPORTED = "A second check found that the client's words do not fully prove this point."


async def _check_meaning(
    claude: Claude, text: str, points: list[Point], trace: list[ModelUse], asked: dict[str, str] | None = None,
    view: str | None = None,
) -> bool:
    """Can only lower a label. If the check itself fails, labels stay and the visitor is told."""
    confirmed = [p for p in points if p.label == Label.confirmed]
    if not claude.settings.meaning_check:
        return False
    if not confirmed:
        return True
    pairs = [{"id": p.id, "point": p.statement, "quote": mask_contacts(p.quote or "")} for p in confirmed]
    for pair in pairs:
        point = next(p for p in confirmed if p.id == pair["id"])
        pair["sentence"] = mask_contacts(sentence_around(view or text, point.spans[0]))
        if asked and pair["id"] in asked:
            pair["question"] = asked[pair["id"]]
    try:
        verdicts = await claude.supports(pairs, mask_contacts(text), trace)
        # The small model says some points are not proven: only those go to a larger model for a second opinion.
        disputed = [pair for pair in pairs if verdicts.get(pair["id"]) is False]
        if disputed and len(claude.models) > 1:
            try:
                verdicts |= await claude.supports(disputed, mask_contacts(text), trace, start=1)
            except AiUnavailable:
                pass  # Keep the stricter answer.
    except AiUnavailable:
        return False
    for p in confirmed:
        if verdicts.get(p.id) is False:
            p.label, p.reason = Label.unclear, NOT_SUPPORTED
    return all(p.id in verdicts for p in confirmed)


def clients_words(message: str, me: list[str] | None) -> str:
    """Without the builder's side of a conversation, so that no later step can take it for the client's."""
    talk = conversation.read(message) if me is not None else None
    return conversation.client_text(message, talk.client(me)) if talk else message


async def analyze(claude: Claude, message: str, me: list[str] | None = None) -> AnalyzeResponse:
    masked = mask_contacts(message)
    talk = conversation.read(message) if me is not None else None
    # Every check below reads `view`. For a conversation it holds only the client's words, each in its own place.
    view = conversation.client_view(masked, talk.client(me)) if talk else masked
    trace: list[ModelUse] = []
    extraction = await claude.extract(
        masked, trace, lambda a: quality.point_problems(view, a.points), conversation.describe(talk, me) if talk else ""
    )
    checked = rules.check_points(view, extraction.points, original=message)
    points = checked.points
    vague = find_vague(view)
    if not points:
        return AnalyzeResponse(
            points=[], vague_words=vague, questions=[], quotes_found=0, rejected=checked.rejected, meaning_checked=False,
            ai_calls=trace,
            notice="We could not find a project request here. Paste the message in which your client asks for work.",
        )  # fmt: skip

    asked = conversation.sign(points, talk, me, message) if talk else {}
    meaning_checked = await _check_meaning(claude, message, points, trace, {i: mask_contacts(q) for i, q in asked.items()}, view)
    quotes_found = len(points)
    if talk:
        conversation.settle_by_time(points, talk, me)
    rules.mark_conflicts(points)
    rules.add_uncovered_vague_words(points, vague, checked.background)
    unused = [*rules.unused_parts(view, points, checked.background), *checked.background]
    unused.sort(key=lambda s: s.start)
    points += rules.missing_points(points, view)
    notice = None
    if not extraction.known_language:
        notice = "ClarifyBrief reads English, Hindi and Hinglish. This message looks like another language, so check every point."
    return AnalyzeResponse(
        points=points, vague_words=vague, questions=questions_for(points), unused=unused,
        background=checked.background, quotes_found=quotes_found, rejected=checked.rejected, meaning_checked=meaning_checked, notice=notice,
        ai_calls=trace,
    )  # fmt: skip


async def builder_test(claude: Claude, message: str, points: list[Point]) -> BuilderResponse:
    settled = [p for p in points if p.label == Label.confirmed]
    masked = mask_contacts(message)
    trace: list[ModelUse] = []

    async def all_plans(start: int = 0):
        answers = await asyncio.gather(
            *(claude.plan(masked, settled, size, trace, lambda p: quality.plan_problems(p, points), start) for size in SIZES)
        )
        return dict(zip(SIZES, answers, strict=True))

    plans = await all_plans()
    if quality.plans_out_of_order(plans) and len(claude.models) > 1:
        try:
            plans = await all_plans(start=1)
        except AiUnavailable:
            pass  # The first plans are still usable.
    shown, differences, questions = compare(plans, points)
    return BuilderResponse(plans=shown, differences=differences, questions=merge(points, questions), ai_calls=trace)


def _is_bare(quote: str, q: Question) -> bool:
    words = " ".join(without_list_numbers(quote).split()).strip(" .!,").lower()
    return len(words.split()) <= 3 or words in (o.lower() for o in q.options)


async def read_reply(
    claude: Claude, message: str, points: list[Point], questions: list[Question], reply: str
) -> ReplyResponse:
    masked = mask_contacts(reply)
    repeated = repeated_in(masked, questions)
    trace: list[ModelUse] = []
    answer = await claude.read_reply(
        mask_contacts(message), points, questions, masked, trace,
        lambda a: quality.reply_problems(masked, a.updates, repeated),
    )  # fmt: skip
    known = {p.id: p for p in points}

    proposals: list[Proposal] = []
    rejected = 0
    asked: dict[str, str] = {}
    for n, update in enumerate(answer.updates, 1):
        checked = rules.check_points(
            masked, [update], original=reply, source=Source.reply, prefix=f"reply{n}-", repeated=repeated
        )
        rejected += checked.rejected
        for after in checked.points:
            if update.question_number and 1 <= update.question_number <= len(questions):
                q = questions[update.question_number - 1]
                asked[after.id] = f"{q.text} Options: {' / '.join(q.options)}" if q.options else q.text
            before = known.get(update.target_id or "")
            # "Yes" means nothing without its question, so show the question and never let it settle another point.
            if after.id in asked and _is_bare(after.quote or "", q):
                after.answer_to = q.text
                if before and not is_about(q, before):
                    before = None
            conflict = (
                before is not None
                and before.label == Label.confirmed
                and after.category in rules.ONE_VALUE
                and rules.value_of(before) != rules.value_of(after)
            ) or (before is not None and (before.kind == "exclusion") != (after.kind == "exclusion")
                  and before.label == Label.confirmed)  # fmt: skip
            proposals.append(Proposal(id=after.id, before=before, after=after, conflict=conflict))

    meaning_checked = await _check_meaning(claude, reply, [p.after for p in proposals], trace, asked)
    return ReplyResponse(proposals=proposals, rejected=rejected, meaning_checked=meaning_checked, ai_calls=trace)
