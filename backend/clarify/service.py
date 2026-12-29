"""The three jobs of the product, without any web code."""

import asyncio

from . import rules
from .ai import AiUnavailable, Claude
from .builder import SIZES, compare
from .models import (
    AnalyzeResponse, BuilderResponse, Label, Point, Proposal, Question, ReplyResponse, Source,
)  # fmt: skip
from .questions import merge, questions_for
from .text import mask_contacts
from .words import find_vague

NOT_SUPPORTED = "A second check found that the client's words do not fully prove this point."


async def _check_meaning(claude: Claude, points: list[Point], asked: dict[str, str] | None = None) -> bool:
    """Can only lower a label. If the check itself fails, labels stay and the visitor is told."""
    confirmed = [p for p in points if p.label == Label.confirmed]
    if not claude.settings.meaning_check:
        return False
    if not confirmed:
        return True
    pairs = [{"id": p.id, "point": p.statement, "quote": mask_contacts(p.quote or "")} for p in confirmed]
    for pair in pairs:
        if asked and pair["id"] in asked:
            pair["question"] = asked[pair["id"]]
    try:
        verdicts = await claude.supports(pairs)
    except AiUnavailable:
        return False
    for p in confirmed:
        if verdicts.get(p.id) is False:
            p.label, p.reason = Label.unclear, NOT_SUPPORTED
    return all(p.id in verdicts for p in confirmed)


async def analyze(claude: Claude, message: str) -> AnalyzeResponse:
    masked = mask_contacts(message)
    extraction = await claude.extract(masked)
    checked = rules.check_points(masked, extraction.points, original=message)
    points = checked.points
    vague = find_vague(message)
    if not points:
        return AnalyzeResponse(
            points=[], vague_words=vague, questions=[], quotes_found=0, rejected=checked.rejected, meaning_checked=False,
            notice="We could not find a project request here. Paste the message in which your client asks for work.",
        )  # fmt: skip

    meaning_checked = await _check_meaning(claude, points)
    rules.mark_conflicts(points)
    quotes_found = len(points)
    rules.add_uncovered_vague_words(points, vague)
    points += rules.missing_points(points)
    notice = None
    if not extraction.in_english:
        notice = "This message does not look like English. ClarifyBrief is built for English, so check every point."
    return AnalyzeResponse(
        points=points, vague_words=vague, questions=questions_for(points), quotes_found=quotes_found,
        rejected=checked.rejected, meaning_checked=meaning_checked, notice=notice,
    )  # fmt: skip


async def builder_test(claude: Claude, message: str, points: list[Point]) -> BuilderResponse:
    settled = [p for p in points if p.label == Label.confirmed]
    masked = mask_contacts(message)
    plans = await asyncio.gather(*(claude.plan(masked, settled, size) for size in SIZES))
    shown, differences, questions = compare(dict(zip(SIZES, plans, strict=True)), points)
    return BuilderResponse(plans=shown, differences=differences, questions=merge(points, questions))


async def read_reply(
    claude: Claude, message: str, points: list[Point], questions: list[Question], reply: str
) -> ReplyResponse:
    masked = mask_contacts(reply)
    answer = await claude.read_reply(mask_contacts(message), points, questions, masked)
    known = {p.id: p for p in points}

    proposals: list[Proposal] = []
    rejected = 0
    asked: dict[str, str] = {}
    for n, update in enumerate(answer.updates, 1):
        checked = rules.check_points(masked, [update], original=reply, source=Source.reply, prefix=f"reply{n}-")
        rejected += checked.rejected
        for after in checked.points:
            if update.question_number and 1 <= update.question_number <= len(questions):
                q = questions[update.question_number - 1]
                asked[after.id] = f"{q.text} Options: {' / '.join(q.options)}" if q.options else q.text
            before = known.get(update.target_id or "")
            conflict = (
                before is not None
                and before.label == Label.confirmed
                and after.category in rules.ONE_VALUE
                and rules.value_of(before) != rules.value_of(after)
            ) or (before is not None and (before.kind == "exclusion") != (after.kind == "exclusion")
                  and before.label == Label.confirmed)  # fmt: skip
            proposals.append(Proposal(id=after.id, before=before, after=after, conflict=conflict))

    meaning_checked = await _check_meaning(claude, [p.after for p in proposals], asked)
    return ReplyResponse(proposals=proposals, rejected=rejected, meaning_checked=meaning_checked)
