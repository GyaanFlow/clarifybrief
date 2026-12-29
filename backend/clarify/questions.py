"""Turns unclear and missing points into short questions that a non-technical client can answer."""

import re

from .builder import DECISIONS, NOT_DECIDED
from .models import Category, Kind, Label, Point, Question, Span
from .rules import CONFLICT_REASON
from .text import find_quote, mask_contacts

# Priority, question, options.
_MISSING: dict[Category, tuple[int, str, tuple[str, ...]]] = {
    Category.pages: (88, "Which pages do you need?", ("One single page", "2 to 5 pages", "More than 5 pages")),
    Category.features: (90, "What must visitors or users be able to do?", ()),
    Category.deadline: (86, "What is the latest date that works for you?", ()),
    Category.budget: (84, "What budget range do you have in mind?", ()),
    Category.content: (80, "Who will provide the text and pictures?", ("I will", "You will", "We share the work")),
    Category.done: (64, "What must be ready for you to call this finished?", ()),
    Category.approval: (60, "Who gives the final approval?", ("I do", "Someone else", "Several people")),
    Category.hosting: (58, "Do you already have a web address and hosting?",
                       ("Yes, both", "Only the web address", "No, please set them up")),
}  # fmt: skip

# The web address is known already, so only the hosting is asked about.
_HOSTING_ONLY = ("Do you already have hosting for the site?", ("Yes", "No, please set it up"))

# An app has screens, not pages.
_SCREENS = ("Which screens should the app have?", ())

_UNCLEAR: dict[Category, tuple[int, str]] = {
    Category.style: (72, "Can you send links to two examples whose style you like?"),
    Category.deadline: (92, "What is the latest date that works for you?"),
    Category.start_date: (62, "On which date should the work start?"),
    Category.budget: (89, "What is the most you want to spend, and in which currency?"),
    Category.pages: (85, "Please list the exact pages you need."),
    Category.features: (83, "Please tell us exactly what this should include."),
}


# The client hesitates about the whole item, so a yes or no settles it.
_MAYBE = re.compile(r"shows that the client has not decided|shows that this may not be part of the first version")


MAX_QUESTIONS = 40  # Nobody answers more, and a reply can carry back 60, with those from the Builder Test.


def _short(quote: str) -> str:
    return quote if len(quote) <= 80 else quote[:77].rstrip() + "..."


def _for_point(p: Point, domain_known: bool = False) -> Question | None:
    if p.label == Label.missing:
        if p.category not in _MISSING:
            return None
        priority, text, options = _MISSING[p.category]
        if p.category == Category.hosting and domain_known:
            text, options = _HOSTING_ONLY
        if p.category == Category.pages and "screens" in p.statement:
            text, options = _SCREENS
        return Question(
            id=f"q-{p.id}", text=text, options=[*options, NOT_DECIDED] if options else [],
            why="The message does not mention this.", priority=priority,
        )  # fmt: skip
    if p.label != Label.unclear:
        return None

    short = _short((p.quote or p.statement).strip().rstrip(".,;:"))
    if p.reason == CONFLICT_REASON:
        return Question(id=f"q-conflict-{p.category}", text="", why=p.reason, priority=96)
    if p.reason and p.reason.startswith("The client asked this as a question"):
        return Question(
            id=f"q-{p.id}", text=f"You asked: “{short}” Should this be part of the project?",
            options=["Yes", "No", NOT_DECIDED], why=p.reason, priority=78,
        )  # fmt: skip
    if p.kind == Kind.deliverable and p.category != Category.goal and _MAYBE.search(p.reason or ""):
        return Question(
            id=f"q-{p.id}", text=f"You wrote “{short}”. Do you want this in the first version?",
            options=["Yes", "No", NOT_DECIDED], why=p.reason, priority=_UNCLEAR.get(p.category, (78,))[0],
        )  # fmt: skip
    priority, ask = _UNCLEAR.get(p.category, (55, "Can you tell us exactly what you want here?"))
    return Question(id=f"q-{p.id}", text=f"You wrote “{short}”. {ask}", why=p.reason or "", priority=priority)


def questions_for(points: list[Point]) -> list[Question]:
    questions: dict[str, Question] = {}
    asked: set[str] = set()
    # Hosting can be missing beside a settled hosting point only when that point is about the web address.
    domain_known = any(p.category == Category.hosting and p.label == Label.confirmed and p.kind != Kind.exclusion for p in points)
    for p in points:
        q = _for_point(p, domain_known)
        if q is None or q.id in questions:
            continue
        if q.id.startswith("q-conflict-"):
            both = [_short(x.quote or x.statement) for x in points if x.category == p.category and x.reason == CONFLICT_REASON]
            q.text = "You wrote " + " and ".join(f"“{b}”" for b in dict.fromkeys(both)) + ". Which one is right?"
            q.text = q.text if len(q.text) <= 600 else "You gave different answers about this. Which one is right?"
            q.options = [*dict.fromkeys(both), NOT_DECIDED][:8]
        elif p.label == Label.unclear and not q.options and p.category in _UNCLEAR:
            # Several vague words about one subject need one question, not several.
            ask = _UNCLEAR[p.category][1]
            if ask in asked and p.category in (Category.style, Category.deadline, Category.start_date, Category.budget):
                continue
            asked.add(ask)
        questions[q.id] = q
    return sorted(questions.values(), key=lambda q: -q.priority)[:MAX_QUESTIONS]


def repeated_in(reply: str, questions: list[Question]) -> list[Span]:
    """Where a client's reply repeats our own words. Those words prove nothing about what the client wants."""
    found: list[Span] = []
    for q in questions:
        text = mask_contacts(q.text)
        # A client may keep only the last sentence of a question. Very short ones could be the client's own words.
        parts = [p for p in re.split(r"(?<=[.?!])\s+", text) if len(p.split()) >= 4]
        for part in {text, *parts}:
            found += find_quote(reply, part)
        if len(q.options) > 1:
            # Only the whole list is ours. One option alone is an answer.
            between = r"[^\w]*(?:[a-h]\))?[^\w]*"
            listed = between.join(re.escape(mask_contacts(o)) for o in q.options)
            found += [Span(start=m.start(), end=m.end()) for m in re.finditer(rf"(?:\ba\)\s*)?{listed}(?!\w)", reply, re.I)]
    return found


# Builder Test questions that ask the same as a question about a missing point.
SAME_SUBJECT = {
    "plan-writing_text": "q-missing-content",
    "plan-photography": "q-missing-content",
    "plan-domain_and_hosting": "q-missing-hosting",
}


def _asked_already(q: Question, points: list[Point], ids: set[str]) -> bool:
    """"Maybe pay online" already has a question, so the plans must not ask about online payment again."""
    if SAME_SUBJECT.get(q.id) in ids:
        return True
    decision = DECISIONS.get(q.id.removeprefix("plan-"))
    return decision is not None and any(
        p.label == Label.unclear and f"q-{p.id}" in ids and re.search(decision.answered_by, p.quote or "", re.I) for p in points
    )


def is_about(q: Question, point: Point) -> bool:
    """Whether a bare answer to this question, such as "Yes", can settle this point."""
    if q.id.startswith("q-conflict-"):
        return q.id == f"q-conflict-{point.category}"
    return f"q-{point.id}" in (q.id, SAME_SUBJECT.get(q.id))


def merge(points: list[Point], from_plans: list[Question]) -> list[Question]:
    """One ranked list. A plan question is dropped when a point question already asks the same thing."""
    base = questions_for(points)
    texts = {q.text for q in base}
    ids = {q.id for q in base}
    extra = [q for q in from_plans if q.text not in texts and not _asked_already(q, points, ids)]
    return sorted([*base, *extra], key=lambda q: -q.priority)
