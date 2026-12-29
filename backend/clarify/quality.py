"""Decides, without any AI, whether an answer is good enough or a larger model should try.

Each function counts problems that code can prove. Zero means that the small model's answer is kept.
"""

import re

from .builder import DECISIONS, AiPlan
from .models import AiPoint, Kind, Point, Source, Span
from .rules import NOT_IN_WORDS, check_points
from .text import HIDDEN
from .words import NEGATION

# A fact the client typed that no point mentions: an amount, a date, or a "no".
_FACT = re.compile(
    r"\d[\d,.]*|\b(?:january|february|march|april|june|july|august|september|october|november|december)\b", re.I
)


def _overlooked(text: str, spans: list[tuple[int, int]]) -> int:
    marks = [*_FACT.finditer(text), *NEGATION.finditer(text)]
    return sum(not any(a <= m.start() and m.end() <= b for a, b in spans) for m in marks)


def reply_problems(text: str, updates: list[AiPoint], repeated: list[Span]) -> int:
    checked = check_points(text, updates, source=Source.reply, repeated=repeated)
    return checked.rejected + sum(p.reason == NOT_IN_WORDS for p in checked.points)


def point_problems(text: str, points: list[AiPoint]) -> int:
    checked = check_points(text, points)
    problems = checked.rejected + sum(p.reason == NOT_IN_WORDS for p in checked.points)
    if not points:
        # A long text with no points may be a miss. A short one, such as "Hello", is not.
        return int(len(text.replace(HIDDEN, "").split()) >= 8)
    # A quote can start just after "no", so a gap this small still counts as covered.
    spans = [(max(0, s.start - 12), s.end + 1) for p in checked.points for s in p.spans]
    return problems + _overlooked(text, spans)


def plan_problems(plan: AiPlan, points: list[Point]) -> int:
    """A plan must not contain something that the client excluded, and must not be empty."""
    excluded = "\n".join(f"{p.statement} {p.quote or ''}" for p in points if p.kind == Kind.exclusion)
    broken = sum(bool(re.search(DECISIONS[d].answered_by, excluded, re.I)) for d in plan.decisions) if excluded else 0
    return broken + (not plan.summary.strip())


def plans_out_of_order(plans: dict[str, AiPlan]) -> bool:
    """Plans must grow from smallest to fullest, or the comparison cannot show anything."""
    sizes = [len(set(plans[size].decisions)) for size in ("smallest", "typical", "fullest")]
    return not (sizes[0] <= sizes[1] <= sizes[2]) or sizes[2] - sizes[0] < 2
