"""The jobs of the product, without any web code."""

import asyncio

from . import conversation, hindi, quality, rules
from .ai import AiUnavailable, Claude
from .builder import SIZES, compare
from .models import (
    AnalyzeResponse, BuilderResponse, Kind, Label, ModelUse, Point, Proposal, Question, Relation, ReplyResponse, ScopeItem,
    ScopeResponse, Source, Verdict,
)  # fmt: skip
from .questions import is_about, merge, questions_for, repeated_in
from .text import mask_contacts, sentence_around, without_list_numbers
from .words import find_vague

MAX_POINTS = 100  # The website may send back 150 points, with those that a visitor adds.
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
    # Hidden in the whole text, where the words around a number tell an amount from a phone number.
    masked = mask_contacts(text)
    pairs = []
    for point in confirmed:
        span = point.spans[0]
        pair = {"id": point.id, "point": mask_contacts(point.statement), "quote": masked[span.start : span.end],
                "sentence": sentence_around(view or masked, span)}  # fmt: skip
        pairs.append(pair)
        if point.earlier:
            pair["note"] = mask_contacts(f"The client said “{'”, “'.join(point.earlier)}” before. This later message replaces it, so that is no contradiction.")
        if asked and pair["id"] in asked:
            pair["question"] = asked[pair["id"]]
    try:
        verdicts = await claude.supports(pairs, masked, trace)
        # The small model says some points are not proven: only those go to a larger model for a second opinion.
        disputed = [pair for pair in pairs if verdicts.get(pair["id"]) is False]
        if disputed and len(claude.models) > 1:
            try:
                verdicts |= await claude.supports(disputed, masked, trace, start=1)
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
    checked = rules.check_points(view, extraction.points[:MAX_POINTS], original=message)
    points = checked.points
    vague = find_vague(view)
    if not points:
        return AnalyzeResponse(
            points=[], vague_words=vague, questions=[], quotes_found=0, rejected=checked.rejected, meaning_checked=False,
            ai_calls=trace,
            notice="We could not find a project request here. Paste the message in which your client asks for work.",
        )  # fmt: skip

    asked = conversation.sign(points, talk, me, message) if talk else {}
    quotes_found = len(points)
    settled = conversation.settle_by_time(points, talk, me) if talk else []
    meaning_checked = await _check_meaning(claude, message, points, trace, {i: mask_contacts(q) for i, q in asked.items()}, view)
    rules.mark_conflicts(points)
    rules.add_uncovered_vague_words(points, vague, checked.background)
    unused = [*rules.unused_parts(view, points, [*checked.background, *settled]), *checked.background]
    unused.sort(key=lambda s: s.start)
    points += rules.missing_points(points, view, extraction.work)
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
    for n, update in enumerate(answer.updates[:MAX_POINTS], 1):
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


def _verdict(before: Point | None, after: Point, relation: Relation) -> Verdict:
    """Code compares the values, so a new amount or date can never pass as agreed."""
    if before is None or relation == Relation.new:
        return Verdict.new
    if before.label != Label.confirmed:
        return Verdict.open
    agreed = rules.numbers_in(f"{before.statement} {before.quote or ''}") | hindi.counts_in(before.quote or "")
    differs = (
        (before.kind == Kind.exclusion) != (after.kind == Kind.exclusion)
        or not rules.numbers_in(after.statement) - {1.0} <= agreed
        or (after.category in rules.ONE_VALUE and rules.value_of(before) != rules.value_of(after))
    )
    return Verdict.changes if differs or relation == Relation.changes else Verdict.agreed


async def check_scope(claude: Claude, points: list[Point], later: str) -> ScopeResponse:
    """Scope Guard: what a later message adds to the agreed brief. Doubt always counts as possible extra work."""
    masked = mask_contacts(later)
    trace: list[ModelUse] = []
    answer = await claude.compare_with_brief(points, masked, trace, lambda a: quality.reply_problems(masked, a.requests, []))
    known = {p.id: p for p in points}
    items: list[ScopeItem] = []
    seen: list[Point] = []
    background, rejected = [], 0
    for n, request in enumerate(answer.requests[:MAX_POINTS], 1):
        checked = rules.check_points(masked, [request], original=later, source=Source.reply, prefix=f"later{n}-")
        rejected += checked.rejected
        background += checked.background
        for after in checked.points:
            before = known.get(request.target_id or "")
            seen.append(after)
            items.append(ScopeItem(id=after.id, verdict=_verdict(before, after, request.relation), before=before, after=after))

    agreed = [i for i in items if i.verdict == Verdict.agreed]
    if agreed:
        pairs = [
            {"id": i.id, "point": mask_contacts(i.after.statement), "sentence": sentence_around(masked, i.after.spans[0]),
             "quote": mask_contacts(f"{i.before.statement} ({i.before.quote or 'added by the builder'})")}  # fmt: skip
            for i in agreed
        ]
        try:
            covered = await claude.covered(pairs, points, trace)
        except AiUnavailable:
            covered = {}
        for i in agreed:
            if covered.get(i.id) is not True:
                i.verdict = Verdict.unsure
    order = [Verdict.changes, Verdict.new, Verdict.unsure, Verdict.open, Verdict.agreed]
    items.sort(key=lambda i: order.index(i.verdict))
    unused = sorted([*rules.unused_parts(masked, seen, background), *background], key=lambda s: s.start)
    return ScopeResponse(items=items, unused=unused, rejected=rejected, ai_calls=trace)
