"""Decides, without any AI, whether an answer is good enough or a larger model should try.

Each function lists problems that code can prove. An empty list means that the small model's answer is kept.
Otherwise the list goes to the next model, so that it knows what to repair.
"""

import re

from .builder import DECISIONS, AiPlan
from .models import AiPoint, Kind, Point, Source, Span
from .rules import NOT_IN_WORDS, Checked, check_points
from .text import HIDDEN, sentence_around
from .words import NEGATION

# A fact the client typed that no point mentions: an amount, a date, or a "no".
_FACT = re.compile(
    r"\d[\d,.]*|\b(?:january|february|march|april|june|july|august|september|october|november|december)\b", re.I
)


def _overlooked(text: str, spans: list[tuple[int, int]]) -> list[str]:
    marks = [*_FACT.finditer(text), *NEGATION.finditer(text)]
    return [
        f"No point covers “{m.group()}” in “{sentence_around(text, Span(start=m.start(), end=m.end()))[:200]}”."
        for m in marks
        if not any(a <= m.start() and m.end() <= b for a, b in spans)
    ]


def _bad_points(points: list[AiPoint], checked: Checked) -> list[str]:
    notes = [f"{checked.rejected} quotes were not copied word for word from the text."] * checked.rejected
    return notes + [
        f"The point “{p.statement[:200]}” has a number, date or currency that is not in its quote “{(p.quote or '')[:200]}”."
        for p in checked.points
        if p.reason == NOT_IN_WORDS
    ]


def reply_problems(text: str, updates: list[AiPoint], repeated: list[Span]) -> list[str]:
    return _bad_points(updates, check_points(text, updates, source=Source.reply, repeated=repeated))


def point_problems(text: str, points: list[AiPoint]) -> list[str]:
    if not points:
        # A long text with no points may be a miss. A short one, such as "Hello", is not.
        return ["No points were found."] * (len(text.replace(HIDDEN, "").split()) >= 8)
    checked = check_points(text, points)
    # A quote can start just after "no", so a gap this small still counts as covered.
    spans = [(max(0, s.start - 12), s.end + 1) for s in [*(s for p in checked.points for s in p.spans), *checked.background]]
    return _bad_points(points, checked) + _overlooked(text, spans)


def plan_problems(plan: AiPlan, points: list[Point]) -> list[str]:
    """A plan must not contain something that the client excluded, and must not be empty."""
    excluded = "\n".join(f"{p.statement} {p.quote or ''}" for p in points if p.kind == Kind.exclusion)
    notes = [
        f"The plan includes “{DECISIONS[d].label}”, but the client ruled it out."
        for d in plan.decisions
        if excluded and re.search(DECISIONS[d].answered_by, excluded, re.I)
    ]
    return notes + ["The summary is empty."] * (not plan.summary.strip())


def plans_out_of_order(plans: dict[str, AiPlan]) -> bool:
    """Plans must grow from smallest to fullest, or the comparison cannot show anything."""
    sizes = [len(set(plans[size].decisions)) for size in ("smallest", "typical", "fullest")]
    return not (sizes[0] <= sizes[1] <= sizes[2]) or sizes[2] - sizes[0] < 2
