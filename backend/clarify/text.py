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
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_PHONE = re.compile(r"(?<![\w.,])\+?\(?\d(?:[\s().-]{0,2}\d){9,14}(?!\w)")


def mask_contacts(text: str) -> str:
    """Replace emails and phone numbers with dots of the same length, so positions still match."""
    for pattern in (_EMAIL, _PHONE):
        text = pattern.sub(lambda m: HIDDEN * len(m.group()), text)
    return text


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
