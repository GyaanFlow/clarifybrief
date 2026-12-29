"""Finding exact quotes, and hiding contact details, without moving any character."""

import re

from .hindi import LETTER
from .models import Span

_SAME = {
    "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201b": "'",
    "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u201f": '"',
    "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "-", "\u2212": "-",
}  # fmt: skip

# The dot under a Hindi letter, which many people leave out, and marks that only change how letters join.
_UNSEEN = "\u093c\u200b\u200c\u200d"
_SAME |= {chr(0x958 + i): c for i, c in enumerate("कखगजडढफय")}

HIDDEN = "\u2022"
_EMAIL = re.compile(r"(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_MOBILE = re.compile(r"(?<![\w.,])(?:(?:\+|00)?91[\s-]{0,2}|0)?[6-9]\d{4}[\s-]?\d{5}(?!\w)")
_PHONE = re.compile(r"(?<![\w.,])\+?\(?\d(?:[\s().-]{0,2}\d){9,14}(?!\w)")

# Numbers that a client needs to see in the brief. They are set aside before looking for phone numbers.
_DAY, _MONTH_NUMBER = r"(?:0?[1-9]|[12]\d|3[01])", r"(?:0?[1-9]|1[0-2])"
_SUM = r"\d[\d,]{2,9}(?:\.\d{1,2})?"
_SUMS = rf"{_SUM}(?:\s?[-\u2013\u2014]\s?{_SUM})?(?![\d-])"
_NOT_PHONE = re.compile(
    rf"(?<![\d+./-])(?:{_DAY}([./-]){_MONTH_NUMBER}\1|{_MONTH_NUMBER}([./-]){_DAY}\2)(?:(?:19|20)\d\d|\d\d)(?![./-]?\d)"  # 20.03.2027
    rf"|(?<![\d+./-])(?:19|20)\d\d([./-]){_MONTH_NUMBER}\3{_DAY}(?!\d)"  # 2027-03-20
    r"|(?<![\d:])\d{1,2}:\d\d(?::\d\d)?(?!\d)"  # 10:30
    rf"|(?:[$\u20ac\u00a3\u20b9]|\b(?:rs\.?|inr|usd|eur|gbp|aed)(?=[\s\d]))\s?{_SUMS}"  # Rs 100000-150000
    rf"|\b(?:budget|bajat|\u092c\u091c\u091f)(?:\s*(?:is|of|:|=|-|hai|around|about|approx\.?|upto|up to|between)){{0,3}}\s*{_SUMS}"
    rf"|(?<![\w+.,-]){_SUMS}\s?(?:/-|(?:rupees?|rupa(?:y|iy)?[ae]y?e?|rs|inr|dollars?|usd|euros?|eur|pounds?|gbp|aed)\b(?!\.?\s?\d)"
    r"|\u0930\u0941\u092a\u092f\u0947|\u0930\u0941\u092a\u090f|\u0930\u0941\u092a\u092f\u0947)",
    re.I,
)
# "25000 30000", "1080 1920 1200 628" and "2024 2025 2026": round amounts, picture sizes and years.
_SIZES = {320, 360, 375, 390, 414, 480, 500, 512, 600, 627, 628, 630, 640, 675, 720, 768, 800, 900, 960, 1000, 1024, 1080, 1200, 1280, 1350,
          1366, 1440, 1500, 1536, 1600, 1920, 2048, 2160, 2560, 3840}  # fmt: skip


def _is_list(number: str) -> bool:
    groups = re.findall(r"\d+", number)
    if "+" in number or "(" in number or any(g.startswith("0") for g in groups):
        return False
    if len(groups) == 1:
        return number.endswith("000000")
    values = [int(g) for g in groups]
    round_sums = all(len(g) >= 4 and g.endswith("00") for g in groups)
    known = len(groups) >= 3 and all(v in _SIZES or 1900 <= v <= 2099 for v in values)
    counting = len(groups) >= 4 and values[-1] < 1000 and all(a < b for a, b in zip(values, values[1:]))
    return round_sums or known or counting


# Characters that nobody can see but an AI can read, and marks that show text in another order than it is written.
_INVISIBLE = re.compile("[\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\U000e0000-\U000e007f]")


def mask_contacts(text: str) -> str:
    """What the AI may see. Emails and phone numbers become dots, and invisible characters lose their meaning.

    Nothing changes its length, so positions still match.
    """
    text = _INVISIBLE.sub("\u200b", text)
    text = _EMAIL.sub(lambda m: HIDDEN * len(m.group()), text)
    seen = _NOT_PHONE.sub(lambda m: "\0" * len(m.group()), text)
    for pattern in (_MOBILE, _PHONE):
        seen = pattern.sub(lambda m: ("\0" if _is_list(m.group()) else HIDDEN) * len(m.group()), seen)
    return "".join(HIDDEN if s == HIDDEN else t for s, t in zip(seen, text, strict=True))


def show_hidden(statement: str, masked: str, original: str) -> str:
    """The AI repeats hidden contact details as dots. The visitor's own text can show them again."""
    runs = iter([original[m.start() : m.end()] for m in re.finditer(f"{HIDDEN}+", masked)])
    return re.sub(f"{HIDDEN}+", lambda m: next(runs, m.group()), statement)


def _normalise(text: str) -> tuple[str, list[int]]:
    """Ignore only letter case, repeated spaces, and quote mark and dash styles."""
    chars: list[str] = []
    positions: list[int] = []
    for i, ch in enumerate(text):
        if ch in _UNSEEN:
            continue
        if ch.isspace():
            if chars and chars[-1] == " ":
                continue
            ch = " "
        ch = _SAME.get(ch, ch)
        for c in ch.lower():
            chars.append(c)
            positions.append(i)
    return "".join(chars), positions


def _end(text: str, i: int) -> int:
    while i < len(text) and text[i] == "\u093c":
        i += 1
    return i


def find_quote(text: str, quote: str) -> list[Span]:
    """Every place where the quote appears as whole words. Near misses are never accepted."""
    haystack, positions = _normalise(text)
    needle = _normalise(quote.strip())[0]
    if not any(c.isalnum() for c in needle):
        return []
    left = rf"(?<!{LETTER})" if re.match(LETTER, needle[0]) else ""
    right = rf"(?!{LETTER})" if re.match(LETTER, needle[-1]) else ""
    return [
        Span(start=positions[m.start()], end=_end(text, positions[m.end() - 1] + 1))
        for m in re.finditer(left + re.escape(needle) + right, haystack)
    ]


# "3. Yes": here 3 is the number of a question, not a fact. It can start any line of a reply.
_LIST_NUMBER = re.compile(r"^[ \t>*-]*(?:q(?:uestion)?\.?\s*)?\d{1,2}\s*[.):](?!\d)", re.I | re.M)


def without_list_numbers(text: str) -> str:
    """The same text with list numbers blanked out, so that no other character moves."""
    return _LIST_NUMBER.sub(lambda m: " " * len(m.group()), text)


_SENTENCE_BREAK = re.compile(r"[.!?\u0964](?=\s|$)|\n")
_CLAUSE_BREAK = re.compile(r"[.!?\u0964](?=\s|$)|[\n;,:]|\b(?:but|however|though|lekin|magar)\b|लेकिन|मगर", re.I)


def _segment(text: str, span: Span, breaks: re.Pattern[str]) -> tuple[int, int]:
    start = max((m.end() for m in breaks.finditer(text) if m.end() <= span.start), default=0)
    end = min((m.end() for m in breaks.finditer(text) if m.start() >= span.end), default=len(text))
    return start, end


def _without_last_mark(text: str, span: Span) -> Span:
    """A quote can include its own final punctuation. Without this, "after" would be the next sentence."""
    end = span.end
    while end > span.start + 1 and not re.match(LETTER, text[end - 1]):
        end -= 1
    return Span(start=span.start, end=end)


def words_before(text: str, span: Span) -> str:
    """The part of the same clause that comes before the quote."""
    start, _ = _segment(text, span, _CLAUSE_BREAK)
    return text[start : span.start]


def around(text: str, span: Span) -> tuple[str, str, str]:
    """What the same sentence says before and after the quote, and what the same clause says after it."""
    span = _without_last_mark(text, span)
    start, stop = _segment(text, span, _SENTENCE_BREAK)
    _, clause_stop = _segment(text, span, _CLAUSE_BREAK)
    return text[start : span.start], text[span.end : stop], text[span.end : clause_stop]


def sentence_around(text: str, span: Span) -> str:
    start, stop = _segment(text, _without_last_mark(text, span), _SENTENCE_BREAK)
    return text[start:stop].strip()


def sentence_before(text: str, span: Span) -> str:
    """The sentence that ends where the sentence of this quote starts, or nothing."""
    start, _ = _segment(text, _without_last_mark(text, span), _SENTENCE_BREAK)
    earlier = text[:start].rstrip()
    return sentence_around(earlier, Span(start=len(earlier) - 1, end=len(earlier))) if earlier else ""
