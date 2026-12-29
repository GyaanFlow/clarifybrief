"""Evidence Lock: ordinary code that decides every label. The AI has no say in this file."""

import calendar
import re
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone

from . import hindi
from .models import AiPoint, Category, Kind, Label, Point, Source, Span, Standing, VagueWord, Work
from .text import around, find_quote, sentence_around, sentence_before, show_hidden, without_list_numbers, words_before
from .words import (
    AFTER_HEDGE, CONDITION, DOUBT_AFTER, FILLER, HEDGES, LATER, NEARLY, NEGATION, NEW_CLAUSE, NO_AFTER, PAST, REPLACED, TOO_MUCH, find_vague,
)  # fmt: skip

# ---- Numbers and dates ----

_NUMBER_WORDS = {
    w: i
    for i, w in enumerate(
        "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen "
        "sixteen seventeen eighteen nineteen twenty".split()
    )
} | {"thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "ninety": 90, "hundred": 100, "dozen": 12}
_SCALE = {"k": 1_000, "thousand": 1_000, "lakh": 100_000, "lakhs": 100_000, "lac": 100_000, "m": 1_000_000,
          "million": 1_000_000, "crore": 10_000_000}  # fmt: skip
_DIGITS = re.compile(r"(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lac|m|million|crore)?(?![a-z])", re.I)
_ORDINAL = re.compile(r"(\d+)(?:st|nd|rd|th)\b", re.I)
_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
_MONTH = re.compile(
    r"\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?"
    r"|nov(?:ember)?|dec(?:ember)?)\b",
    re.I,
)
_MONTH_WITH_DAY = re.compile(rf"\d\s*(?:st|nd|rd|th)?\s*(?:of\s+)?{_MONTH.pattern}|{_MONTH.pattern}\s*\d", re.I)
_WEEKDAY = re.compile(r"\b(mon|tues|wednes|thurs|fri|satur|sun)day\b", re.I)
_ISO_DATE = re.compile(r"\b\d{4}-\d{1,2}-\d{1,2}\b")
_SLASH_DATE = re.compile(r"\b(\d{1,2})[/.-](\d{1,2})(?:[/.-]\d{2,4})?\b")
_CURRENCY = re.compile(
    r"[$€£₹]|\b(?:rs|inr|usd|eur|gbp|aud|cad|aed|rupees?|dollars?|euros?|pounds?|lakhs?|crores?)\b|\brs\.?\s*\d", re.I
)


def numbers_in(text: str) -> set[float]:
    text = _ORDINAL.sub(r"\1 ", hindi.plain(text))
    found = {
        float(n.replace(",", "").rstrip(".")) * _SCALE.get(scale.lower(), 1) for n, scale in _DIGITS.findall(text)
    }
    found |= {float(_NUMBER_WORDS[w]) for w in re.findall(r"[a-z]+", text.lower()) if w in _NUMBER_WORDS}
    return found


def _dates_in(text: str) -> set[str]:
    text = hindi.plain(text)
    months = set()
    for m in _MONTH.finditer(text):
        # "may" is usually a verb, so it counts as a month only when capitalised or next to a day.
        if m.group().lower() == "may" and m.group() != "May" and not _MONTH_WITH_DAY.search(text):
            continue
        months.add(_MONTHS[[m.group().lower().startswith(x) for x in _MONTHS].index(True)])
    return months | {m.group(1).lower() for m in _WEEKDAY.finditer(text)}


def _currencies_in(text: str) -> set[str]:
    kinds = {"$": "usd", "dollar": "usd", "€": "eur", "euro": "eur", "£": "gbp", "pound": "gbp", "₹": "inr",
             "rs": "inr", "rupee": "inr", "lakh": "inr", "crore": "inr"}  # fmt: skip
    found = set()
    for m in _CURRENCY.finditer(hindi.plain(text)):
        word = m.group().lower().strip(" .0123456789").rstrip("s") or "rs"
        found.add(kinds.get(word, "inr" if word == "r" else word))
    return found


def _numbers_match(statement: str, quote: str) -> bool:
    # "one" is often not a number ("one website"), so it never fails a point.
    return (
        numbers_in(statement) - {1.0} <= numbers_in(quote) | hindi.counts_in(quote)
        and _dates_in(statement) <= _dates_in(quote)
        and _currencies_in(statement) <= _currencies_in(quote)
    )


_DAY_MONTH = re.compile(rf"(?<![\d,.])(\d{{1,2}})\s*(?:st|nd|rd|th)?\s*(?:of\s+)?{_MONTH.pattern}(?:\W{{1,3}}(\d{{4}})(?!\d))?", re.I)
_MONTH_DAY = re.compile(rf"{_MONTH.pattern}\s*(\d{{1,2}})(?:st|nd|rd|th)?(?![\d:])(?:\W{{1,3}}(\d{{4}})(?!\d))?", re.I)
_MONTH_YEAR = re.compile(rf"{_MONTH.pattern}\W{{1,3}}(\d{{4}})(?!\d)", re.I)
_NUMBER_DATE = re.compile(r"(?<![\d./-])(?:(?P<y>\d{4})-(?P<m>\d{1,2})-(?P<d>\d{1,2})|(?P<a>\d{1,2})([./-])(?P<b>\d{1,2})\5(?P<year>\d{4}|\d{2}))(?![\d/-])")


def today() -> date:
    """The date in India, where most visitors are. A date counts as past one day later, so it is right everywhere."""
    return datetime.now(timezone(timedelta(hours=5, minutes=30))).date()


def _days_in(quote: str) -> list[tuple[int, int, int | None]]:
    """Every (day, month, year) in the quote. The day is 0 when only a month and a year are given."""
    def month(name: str) -> int:
        return [name.lower().startswith(x) for x in _MONTHS].index(True) + 1

    found = []
    for pattern, order in ((_DAY_MONTH, (1, 2, 3)), (_MONTH_DAY, (2, 1, 3)), (_MONTH_YEAR, (None, 1, 2))):
        for m in pattern.finditer(quote):
            day, name, year = (m.group(i) if i else None for i in order)
            found.append((int(day or 0), month(name), int(year) if year else None))
        quote = pattern.sub(lambda m: " " * len(m.group()), quote)
    for m in _NUMBER_DATE.finditer(quote):
        if m["y"]:
            found.append((int(m["d"]), int(m["m"]), int(m["y"])))
            continue
        a, b, year = int(m["a"]), int(m["b"]), int(m["year"]) + (2000 if len(m["year"]) == 2 else 0)
        found.append((b, a, year) if b > 12 >= a else (a, b, year))
    return found


def _impossible_or_past(quote: str) -> str | None:
    for day, month, year in _days_in(quote):
        if not 1 <= month <= 12 or day > calendar.monthrange(year or 2028, month)[1] or (year is not None and not 1 <= year <= 9999):
            return "This date does not exist in the calendar."
        if year and date(year, month, day or calendar.monthrange(year, month)[1]) < today() - timedelta(days=1):
            return "This date is already in the past."
    return None


def _date_problem(quote: str) -> str | None:
    quote = hindi.plain(quote)
    if problem := _impossible_or_past(quote):
        return problem
    if _MONTH_WITH_DAY.search(quote) or _ISO_DATE.search(quote):
        return None
    slash = _SLASH_DATE.search(quote)
    if slash:
        first, second = int(slash.group(1)), int(slash.group(2))
        if first <= 12 and second <= 12 and first != second:
            return "This date can be read as day/month or month/day."
        return None
    if _dates_in(quote) - {m.group(1).lower() for m in _WEEKDAY.finditer(quote)}:
        return None  # A named month, such as "by March".
    return "This does not give a calendar date, so different people could count it differently."


# ---- One point ----

ONE_VALUE = (Category.deadline, Category.start_date, Category.budget)

_INFO_QUESTION = re.compile(
    r"^(?:(?:hi|hello|also|and|so|btw)\b[\s,]*)*(?:do|does|is|are|should|what|which|how|when|where|who|why"
    r"|(?:can|could|would|will) you also|can we also|is it possible)\b|^(?:(?:hi|hello|namaste|aur|ji)\b[\s,]*)*(?:" + hindi.QUESTION + ")",
    re.I,
)
UNDECIDED = "The client does not seem to have decided this yet."
HIDDEN_PART = "This has a phone number or an email address, which the AI could not see. Check it yourself."
NOT_IN_WORDS = "A number, date or currency in this point is not in the client's words."
_LOOSE_COMPARISON = re.compile(r"\b(?:same as|similar to|something like|just like)\b", re.I)


_AMOUNT = r"(?:rs\.?|inr|[$€£₹])?\s*\d[\d,]*(?:\.\d+)?\s*(?:k|lakhs?|thousand|hazaa?r|hajaa?r|हज़?ार|लाख|st|nd|rd|th)?\b"
_END = rf"{_AMOUNT}(?:\s*(?:of\s+)?{_MONTH.pattern})?"
_RANGE = re.compile(
    rf"(?<![\d/.,-])(?:between\s+{_END}\s*and|{_END}\s*(?P<join>[-\u2013\u2014]|to|or|se|ya|से|या))\s*{_END}(?![\d/]|-\d)", re.I
)
_TWO_SUMS = re.compile(r"(?<![\d.,])\d[\d,]{3,}\s+\d[\d,]{3,}(?![\d.])")  # "25000 30000"
_OR_BEFORE = re.compile(rf"\b(?:or|{hindi.OR})\s+(?:an?\s+|the\s+)?$", re.I)
_OR_AFTER = re.compile(rf"^\s*,?\s*(?:or\b(?!\s+so\b)|(?:{hindi.OR})(?!{hindi.LETTER}))", re.I)
_AFTER_DATE = re.compile(r"\b(?:after|not before|no earlier than)\s+(?:the\s+)?$", re.I)


def _after_no(before: str) -> str | None:
    """The words between the last "no" of this sentence and the quote, if both belong to one clause."""
    found = list(NEGATION.finditer(before))
    between = before[found[-1].end() :] if found else ""
    return between if found and not NEW_CLAUSE.search(between) else None


def _in_negated_list(before: str, after: str) -> bool:
    """"We don't want pop-ups, ads or a blog" rules out all three, although commas stand between them."""
    between = _after_no(before)
    return between is not None and bool(re.search(r"\bn?or\b", between + re.split(r"[.,;]", after)[0], re.I))


def _changed_by_sentence(text: str, point: AiPoint, spans: list[Span], kind: Kind) -> str | None:
    """A true quote can still be half of the story, so read the rest of its sentence too."""
    said = numbers_in(point.statement)
    for span in spans:
        quote = text[span.start : span.end]
        before, after, clause_after = around(text, span)
        sentence = before + quote + after

        if kind != Kind.exclusion and not NEGATION.search(quote) and _in_negated_list(before, after):
            return "The client seems to rule this out in the same sentence."
        for m in _RANGE.finditer(sentence):
            given = numbers_in(m.group())
            whole = given <= said and (m["join"] or "").lower() not in ("or", "ya", "या")
            # "5 to 7 pages" is a clear answer. A budget or a date with two ends still needs one: which end counts?
            if said & given and (not whole or point.category in ONE_VALUE):
                return f"“{m.group().strip()}” is a range or a choice, not one answer."
        if condition := CONDITION.search(sentence):
            return f"“{condition.group().strip()}” means that this depends on something."
        if doubt := DOUBT_AFTER.search(clause_after):
            return f"“{doubt['doubt'].strip()}” shows that the client has not decided."
        if hedge := AFTER_HEDGE.search(clause_after):
            return f"“{hedge.group().strip()}” shows that the client has not decided."
        if REPLACED.search(before):
            return "The client seems to want something else in place of this."
        if point.category == Category.budget and TOO_MUCH.search(sentence):
            return "The client may be saying that this amount is too high."
        if point.category == Category.deadline and any(
            _AFTER_DATE.search(sentence[: len(before) + m.start()]) for m in re.finditer(r"\d+", quote)
        ):
            return "This is a date to wait for, not a date to finish by."
        if kind == Kind.deliverable or point.category == Category.features:
            if later := LATER.search(words_before(text, span) + quote + clause_after):
                return f"“{later.group()}” shows that this may not be part of the first version."
        if kind == Kind.deliverable:
            if PAST.search(before):
                return "The client may be describing what they already have or had."
            half = re.search(r"\bor\b", quote, re.I) and not re.search(r"\bor\b", point.statement, re.I)
            if half or _OR_BEFORE.search(before) or _OR_AFTER.search(after):
                return "The client named a choice here and has not picked one."
    return None


def _of_another_number(hedge: re.Match[str], before: str) -> bool:
    after = before[hedge.end() :]
    return bool(NEARLY.search(hedge.group()) and re.search(r"\d", after) and re.search(r"[^\W\d_]{2,}", after))


def _why_unclear(text: str, point: AiPoint, spans: list[Span], kind: Kind, in_reply: bool) -> str | None:
    quote = text[spans[0].start : spans[0].end]
    if in_reply:
        quote = without_list_numbers(quote)
    before = [words_before(text, s) for s in spans]

    if not _numbers_match(point.statement, quote):
        return NOT_IN_WORDS

    hedge = HEDGES.search(quote) or next(
        # Read together with the quote, because "about" counts only before a number: "about" + "5 pages".
        (m for b in before for m in HEDGES.finditer(b + quote) if m.start() < len(b) and not _of_another_number(m, b)), None
    )
    if hedge:
        return f"“{hedge.group()}” shows that the client has not decided."

    if reason := _changed_by_sentence(without_list_numbers(text) if in_reply else text, point, spans, kind):
        return reason

    # A vague word matters when the point repeats it, or when the point is about that very subject.
    for vague in find_vague(quote):
        subject = {vague.category} | ({Category.start_date} if vague.category == Category.deadline else set())
        repeated = vague.word.lower() in point.statement.lower()
        if repeated or point.category in subject & {Category.style, Category.deadline, Category.start_date,
                                                    Category.budget} or _LOOSE_COMPARISON.search(vague.word):  # fmt: skip
            return f"“{vague.word}” can mean different things to different people."
        if vague.category == Category.features and point.category in (Category.pages, Category.features):
            return f"“{vague.word}” does not say exactly what is included."

    if kind == Kind.exclusion:
        listed = any(_after_no(around(text, s)[0]) is not None for s in spans)
        ruled_out = any(NO_AFTER.search(around(text, s)[2]) for s in spans)
        if not (listed or ruled_out or NEGATION.search(quote) or any(NEGATION.search(b) for b in before)):
            return "The client's words do not clearly say that this is not included."
    elif any(NEGATION.search(b) for b in before) and not NEGATION.search(quote):
        return "The words just before this quote say “no” or “not”."
    elif not NEGATION.search(quote) and any(NO_AFTER.search(around(text, s)[2]) for s in spans):
        return "The words just after this quote say “no” or “not”."

    if any(
        (sentence := sentence_around(text, s)).endswith("?") and _INFO_QUESTION.search(sentence) for s in spans
    ):
        return "The client asked this as a question. It is not a decision yet."

    if point.category in (Category.deadline, Category.start_date) and (problem := _date_problem(quote)):
        return problem
    if point.category == Category.budget and numbers_in(quote) and not _currencies_in(quote):
        return "The client gave an amount but no currency."
    if point.category == Category.budget and (two := _TWO_SUMS.search(quote)):
        return f"“{two.group()}” is a range or a choice, not one answer."
    if point.standing == Standing.undecided:
        return UNDECIDED
    return None


_FINISH = re.compile(r"\b(?:launch\w*|(?:go|goes|going) live|live (?:on|by|before|ho|kar\w*|chahiye)|finish\w*|ready|deliver\w*|complet\w*)\b", re.I)
_CALLED_DEADLINE = re.compile(r"^\W*(?:new |final )?deadline\b", re.I)
# "Tell me what it will cost" asks for our price. It does not say what the client can spend.
_ASKS_PRICE = re.compile(rf"\b(?:how much|quot(?:e|ation)|estimate|kitn[aei]|what (?:it|this|that|you|the \w+)(?: \w+)? (?:costs?|charge)|(?:your|the) (?:price|rate|charges)\W*(?:by|before|\?))\b|{hindi.script('कितना|कितने|कितनी')}", re.I)
_TELL_US = re.compile(rf"\b(?:let (?:me|us) know|tell (?:me|us)|send (?:me|us)|answer|reply|get back|bata\w*)\b|{hindi.script('बता|बताना|बताइए|बताओ')}", re.I)
_CAN_SPEND = re.compile(r"\b(?:budget|spend|afford|bajat|kharch kar\w*)\b|बजट|खर्च कर", re.I)
_WAY_TO_PAY = re.compile(r"\b(?:cash|upi|cards?|paypal|razorpay|stripe|invoice|bank transfer|cheques?|checks?|advance|instal?ments?|payments?)\b|नकद|भुगतान", re.I)
_WORK_DATE = re.compile(_FINISH.pattern + r"|\b(?:need|want|deadline|start|online|chahiye)\w*\b|चाहिए|तैयार", re.I)
_START = re.compile(r"\b(?:start|begin|kick ?off|commence)\w*\b", re.I)
# "People should book classes" is something to build, even if the AI files it under who the visitors are.
_ACTION = re.compile(r"(?<!who )(?<!that )\b(?:(?:should|must)(?! (?:be|feel|like|love|know|have)\b)|(?:should |must )?be able to) \w+", re.I)
_NEVER_BUILT = {Category.audience, Category.style, Category.start_date, Category.deadline, Category.budget,
                Category.approval, Category.done}  # fmt: skip


def _when_to_answer(text: str, span: Span) -> bool:
    """"Tell me the price by Monday", or "How much is it? Please answer by Monday". """
    sentence, before = sentence_around(text, span), sentence_before(text, span)
    own = words_before(text, span) + text[span.start : span.end]
    return bool(_TELL_US.search(sentence) and _ASKS_PRICE.search(f"{before} {sentence}") and not _WORK_DATE.search(own))


MAX_SPANS = 50  # A word can be repeated hundreds of times. Point allows this many places.


@dataclass
class Checked:
    points: list[Point] = field(default_factory=list)
    rejected: int = 0
    background: list[Span] = field(default_factory=list)


def _own_words(text: str, span: Span, repeated: list[Span]) -> bool:
    """False when a quote from a reply holds only our own repeated question, or only a list number."""
    chars = list(without_list_numbers(text[span.start : span.end]))
    for r in repeated:
        for i in range(max(r.start, span.start), min(r.end, span.end)):
            chars[i - span.start] = " "
    return any(c.isalnum() for c in chars)


def check_points(
    text: str, ai_points: list[AiPoint], *, original: str | None = None, source: Source = Source.request,
    prefix: str = "p", repeated: list[Span] | None = None,
) -> Checked:  # fmt: skip
    """Label each suggestion. `text` is what the AI saw; `original` has contact details still visible.

    `repeated` marks the parts of a reply that only repeat the questions we sent.
    """
    in_reply = source == Source.reply
    result = Checked()
    for n, ai_point in enumerate(ai_points, 1):
        spans = find_quote(text, ai_point.quote)[:MAX_SPANS]
        if in_reply:
            spans = [s for s in spans if _own_words(text, s, repeated or [])]
        if not spans or not ai_point.statement.strip():
            result.rejected += 1
            continue
        said = text[spans[0].start : spans[0].end]
        if ai_point.standing == Standing.background and ai_point.kind == Kind.deliverable and (LATER.search(said) or HEDGES.search(said)):
            # "App, maybe later" is a wish that is still open, so it must stay visible as a question.
            ai_point = ai_point.model_copy(update={"standing": Standing.undecided})
        if ai_point.standing == Standing.background:
            result.background += spans[:1]
            continue
        quote = text[spans[0].start : spans[0].end]
        kind = ai_point.kind
        if kind == Kind.deliverable and _after_no(quote) is not None and not HEDGES.search(quote):
            kind = Kind.exclusion
        category = ai_point.category
        if category == Category.audience and kind != Kind.exclusion and _ACTION.search(quote):
            category, kind = Category.features, Kind.deliverable
            ai_point = ai_point.model_copy(update={"category": category, "kind": kind})
        if kind == Kind.deliverable and category in _NEVER_BUILT:
            kind = Kind.detail
        # "Launch by 20 March" is when the work must be finished, even if the AI calls it a start.
        if category == Category.start_date:
            clause = words_before(text, spans[0]) + quote
            if (_FINISH.search(clause) or _CALLED_DEADLINE.search(ai_point.statement)) and not _START.search(clause):
                category = Category.deadline
                ai_point = ai_point.model_copy(update={"category": category})
        asked = sentence_around(text, spans[0]) if category == Category.budget else ""
        if _ASKS_PRICE.search(asked) and not (numbers_in(quote) or _CAN_SPEND.search(asked) or find_vague(quote)):
            category = Category.other
            ai_point = ai_point.model_copy(update={"category": category})
        # "Payment stays in cash" is a way to pay, not an amount.
        if category == Category.budget and _WAY_TO_PAY.search(quote) and not (numbers_in(quote) or _CAN_SPEND.search(quote) or find_vague(quote)):
            category = Category.other
            ai_point = ai_point.model_copy(update={"category": category})
        # "Tell me the price by Monday" is a date for our answer, not for the work.
        if category in (Category.deadline, Category.start_date) and _when_to_answer(text, spans[0]):
            category = Category.other
            ai_point = ai_point.model_copy(update={"category": category})
        # A quote that is only a vague word belongs to that word's subject, whatever the AI says.
        vague = find_vague(quote)
        if vague and vague[0].word == quote and category == Category.other:
            category = vague[0].category
        reason = _why_unclear(text, ai_point, spans, kind, in_reply)
        shown = (original or text)[spans[0].start : spans[0].end]
        if shown != quote:
            reason = reason or HIDDEN_PART
        result.points.append(
            Point(
                id=f"{prefix}{n}",
                category=category,
                kind=kind,
                statement=(ai_point.statement.strip() if shown == quote else show_hidden(ai_point.statement.strip(), quote, shown))[:1000],
                quote=shown,
                spans=spans,
                label=Label.unclear if reason else Label.confirmed,
                source=source,
                reason=reason,
            )
        )
    _join_lone_doubts(result.points)
    return result


def _join_lone_doubts(points: list[Point]) -> None:
    """The AI may list "around" beside "80k". That word is no point of its own: it belongs to the amount."""
    for lone in [p for p in points if p.quote and HEDGES.fullmatch(p.quote.strip())]:
        near = [p for p in points if p.category == lone.category and p is not lone and not HEDGES.fullmatch((p.quote or "").strip())]
        if near:
            owner = min(near, key=lambda p: abs(p.spans[0].start - lone.spans[0].start))
            owner.spans += [s for s in lone.spans if not any(o.start < s.end and s.start < o.end for o in owner.spans)]
            del owner.spans[MAX_SPANS:]
            points.remove(lone)


# ---- All points together ----

CONFLICT_REASON = "The client gave two different answers for this."


def value_of(point: Point) -> tuple:
    text = point.quote or point.statement
    if point.source == Source.reply:
        text = without_list_numbers(text)
    return (frozenset(numbers_in(text) | hindi.counts_in(text)), frozenset(_dates_in(text)))


def mark_conflicts(points: list[Point]) -> None:
    for category in ONE_VALUE:
        same = [p for p in points if p.category == category and any(value_of(p))]
        if len({value_of(p) for p in same}) > 1:
            for p in same:
                p.label, p.reason = Label.unclear, CONFLICT_REASON


def add_uncovered_vague_words(points: list[Point], vague: list[VagueWord], background: list[Span] = ()) -> None:
    """The AI may skip a vague word. Our list never does."""
    seen: set[str] = set()
    for v in vague:
        covered = any(
            p.label == Label.unclear and any(s.start <= v.start and v.end <= s.end for s in p.spans) for p in points
        )
        covered = covered or any(s.start <= v.start and v.end <= s.end for s in background)
        if covered or v.word.lower() in seen:
            continue
        seen.add(v.word.lower())
        points.append(
            Point(
                id=f"vague-{v.start}",
                category=v.category,
                statement=f"What “{v.word}” means",
                quote=v.word,
                spans=[Span(start=v.start, end=v.end)],
                label=Label.unclear,
                reason=f"“{v.word}” can mean different things to different people.",
            )
        )


_PIECE_END = re.compile(rf"[.!?,;:\u0964]+(?=\s|$)|\n|\b(?:and|but|also|plus)\b|{hindi.AND}", re.I)
_WORD = re.compile(rf"{hindi.LETTER}+(?:['\u2019-]{hindi.LETTER}+)*")


def unused_parts(text: str, points: list[Point], background: list[Span] = ()) -> list[Span]:
    """Client words that no point covers, so that nothing is dropped without a warning. Some will be small talk."""
    covered = [False] * len(text)
    for s in [*(s for p in points for s in p.spans), *background]:
        covered[s.start : s.end] = [True] * (s.end - s.start)

    found: list[Span] = []
    start = 0
    for end, after in [*((m.start(), m.end()) for m in _PIECE_END.finditer(text)), (len(text), len(text))]:
        words = [m for m in _WORD.finditer(text, start, end)]
        start = after
        parts: list[list[re.Match[str]]] = [[]]
        for w in words:
            if any(covered[w.start() : w.end()]):
                parts.append([])
            else:
                parts[-1].append(w)
        partly_used = len(parts) > 1
        for part in parts:
            while part and part[0].group().lower().replace("\u2019", "'") in FILLER:
                part.pop(0)
            while part and part[-1].group().lower().replace("\u2019", "'") in FILLER:
                part.pop()
            # One word beside a used quote is usually only grammar, such as "launch" before "by 20 March".
            if len(part) > partly_used:
                found.append(Span(start=part[0].start(), end=part[-1].end()))
    return found


REQUIRED = {
    Category.pages: "Which pages are needed",
    Category.features: "What people must be able to do",
    Category.content: "Who provides the text and pictures",
    Category.deadline: "When it must be finished",
    Category.budget: "How much the client can spend",
    Category.hosting: "Where it will be hosted, and who pays for it",
    Category.approval: "Who gives the final approval",
    Category.done: "When the work counts as finished",
}


_ONLINE = re.compile(r"\b(?:web ?sites?|sites?|web|apps?|online|pages?|shop|store|portal|platform|software|blog)\b|वेबसाइट|साइट|ऐप|ऑनलाइन|पेज", re.I)
_NOT_ONLINE = re.compile(
    r"\b(?:logos?|posters?|flyers?|brochures?|banners?|business cards?|videos?|illustrations?|packaging|menus? design)\b", re.I
)


_PAGE = re.compile(r"\b(?:\w*pages?|screens?|sections?|tabs?)\b|पेज|पन्ने", re.I)


_DOMAIN = re.compile(r"\b(?:sub)?domains?\b|\bweb ?address(?:es)?\b|\burl\b", re.I)
_HOSTING = re.compile(
    r"\b(?:host\w*|servers?|cloud|aws|azure|vps|vercel|netlify|heroku|wix|shopify|squarespace|webflow|wordpress)\b", re.I
)


_PHONE_KIND = re.compile(r"\b(?:android|iphones?|ipads?|ios|play store|app store)\b", re.I)


def _only_domain(point: Point) -> bool:
    """"You will buy the domain" settles the web address. It does not say where the site is hosted."""
    text = f"{point.statement} {point.quote or ''}"
    return point.category == Category.hosting and bool(_DOMAIN.search(text)) and not _HOSTING.search(text)


def answers_subject(point: Point) -> bool:
    """A number of something else, such as "25 products", does not say which pages are needed."""
    if _only_domain(point):
        return False
    if point.category == Category.hosting and _PHONE_KIND.search(point.quote or "") and not _HOSTING.search(point.quote or ""):
        return False  # "Android only" says where an app runs, not who hosts it.
    if point.kind == Kind.exclusion:
        return False
    text = f"{point.statement} {point.quote or ''}"
    return point.category != Category.pages or not numbers_in(text) or bool(_PAGE.search(text))


# "A poster for our online shop" is still a poster, but "design a website" is not, whatever the AI calls it.
_SURELY_ONLINE = re.compile(r"\b(?:web ?sites?|sites?|apps?|web ?pages?|landing pages?|portal|platform|software)\b|वेबसाइट|साइट|ऐप", re.I)
_OFFLINE = (Work.design, Work.media, Work.writing)
_ON_SCREENS = "Which screens are needed"


def missing_points(points: list[Point], text: str = "", work: Work | None = None) -> list[Point]:
    covered = {p.category for p in points if answers_subject(p)}
    if (_NOT_ONLINE.search(text) and not _ONLINE.search(text)) or (work in _OFFLINE and not _SURELY_ONLINE.search(text)):
        # A logo has no pages, visitors or hosting, so asking about them would only confuse the client.
        covered |= {Category.pages, Category.features, Category.hosting}
    return [
        Point(id=f"missing-{c.value}", category=c, statement=_ON_SCREENS if work == Work.app and c == Category.pages else text, label=Label.missing,
              reason="The client did not mention this.")  # fmt: skip
        for c, text in REQUIRED.items()
        if c not in covered
    ]
