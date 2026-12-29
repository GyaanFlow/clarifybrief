"""Reads a pasted chat or email thread: who wrote what, and when. No AI, so a builder's words can never become the client's."""

import re
from dataclasses import dataclass

from .models import Kind, Label, Person, Point, Span
from .rules import CONFLICT_REASON, ONE_VALUE, value_of
from .text import mask_contacts

MAX_CONVERSATION = 12_000
FIRST_PART = "No name (first part)"

_DATE = r"\d{1,4}[./-]\d{1,2}[./-]\d{2,4}"
_TIME = r"\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[ap]\.?\s?m\.?)?"
_WHEN = rf"(?:{_DATE},?\s+{_TIME}|{_TIME},?\s+{_DATE})"
_MARKS = "[\u200e\u200f\u202a\u202c\ufeff]*"
# "[15/01/2027, 10:30:45] Priya: Hi", "15/01/27, 10:30 am - Priya: Hi" and "[10:30, 15/01/2027] Priya: Hi".
_CHAT_APP = re.compile(rf"^{_MARKS}(?:\[(?P<a>{_WHEN})\]\s*|(?P<b>{_WHEN})\s+[-\u2013]\s+){_MARKS}(?:(?P<who>[^:\n]{{1,60}}):[ \t]*)?", re.I | re.M)
_NAME_LINE = re.compile(r"^(?P<who>[^\W\d_][^:\n]{0,30}|\+?\d[\d ()-]{8,18}):[ \t]+(?=\S)", re.M)
_EMAIL_HEAD = re.compile(r"^[ \t>]*From:[ \t]*(?P<who>[^\n]+)\n(?:[ \t>]*(?:To|Cc|Bcc|Sent|Date|Subject|Reply-To):[^\n]*\n)*", re.I | re.M)
# "Budget: 50k" is a line of a brief, not a person who is speaking.
_NOT_A_NAME = re.compile(
    r"\b(?:budget|deadline|pages?|features?|goals?|style|colou?rs?|content|hosting|domain|date|time|note|ps|title|name|e-?mail|phone|address"
    r"|website|site|app|logo|scope|project|price|cost|launch|start|end|questions?|answers?|https?|option|step|week|day|phase|requirements?"
    r"|deliverables?|audience|timeline|also|and|important|contact|about|home|services?|example|to|from|subject|cc|sent|must|need|want)\b", re.I
)  # fmt: skip
_NO_WORDS = re.compile(
    r"^\W*(?:<?(?:media|image|video|audio|sticker|gif|document|contact card) omitted>?|<attached: [^>]*>|(?:this message was|you) deleted.*"
    r"|messages and calls are end-to-end encrypted.*|missed (?:voice|video) call.*|null)\W*$", re.I
)  # fmt: skip


@dataclass(frozen=True)
class Message:
    who: str
    start: int
    end: int
    when: str | None = None


@dataclass(frozen=True)
class Conversation:
    messages: list[Message]
    in_order: bool  # Emails are often pasted newest first, so their order proves nothing.

    def people(self, text: str) -> list[Person]:
        names = dict.fromkeys(m.who for m in self.messages)
        return [
            Person(name=n, messages=len(said := [m for m in self.messages if m.who == n]),
                   sample=" ".join(text[said[0].start : said[0].end].split())[:80])  # fmt: skip
            for n in names
        ]

    def client(self, me: list[str]) -> list[Message]:
        return [m for m in self.messages if m.who not in me]


def _messages(text: str, heads: list[re.Match[str]]) -> list[Message]:
    """Each message ends where the next one starts. Notices from the app itself have no name and are left out."""
    found = []
    if heads and text[: heads[0].start()].strip():
        found.append(Message(FIRST_PART, 0, heads[0].start()))
    for head, after in zip(heads, [*heads[1:], None]):
        body = text[head.end() : after.start() if after else len(text)]
        groups = head.groupdict()
        who = re.sub(r"\s*<[^>]*>|[\"*\u200e\u200f\u202a\u202c]", "", groups["who"] or "").strip()
        if who and body.strip() and not _NO_WORDS.match(body):
            start = head.end() + len(body) - len(body.lstrip())
            found.append(Message(who[:60], start, head.end() + len(body.rstrip()), " ".join((groups.get("a") or groups.get("b") or "").split())[:40] or None))
    return found


def read(text: str) -> Conversation | None:
    """None when this is not clearly a conversation. Then the whole text counts as the client's."""
    if heads := list(_CHAT_APP.finditer(text)):
        found = _messages(text, heads)
        return Conversation(found, in_order=True) if found else None
    heads = list(_EMAIL_HEAD.finditer(text))
    if len(heads) > 1:
        found = _messages(text, heads)
        return Conversation(found, in_order=False) if len({m.who for m in found}) > 1 else None
    heads = [h for h in _NAME_LINE.finditer(text) if not _NOT_A_NAME.search(h["who"])]
    names = [h["who"].strip() for h in heads]
    talks = len(heads) >= 3 and 2 <= len(set(names)) <= 8 and len(set(names)) < len(names) and not text[: heads[0].start()].strip()
    return Conversation(_messages(text, heads), in_order=True) if talks else None


def client_view(text: str, said: list[Message]) -> str:
    """The same text, with everything that the client did not write blanked out. Nothing moves, so positions still match."""
    out, at = [], 0
    for start, end in [*((m.start, m.end) for m in said), (len(text), len(text))]:
        gap = max(0, start - at)
        # The mark in the middle keeps a quote from running from one message into the next.
        out.append(("\n\0" + "\n" * gap)[:gap] if gap > 1 else "\n" * gap)
        out.append(text[max(at, start) : end])
        at = max(at, end)
    return "".join(out)


def client_text(text: str, said: list[Message]) -> str:
    return "\n".join(text[m.start : m.end] for m in said)


def describe(conversation: Conversation, me: list[str]) -> str:
    """Tells the AI who is who. Phone numbers that serve as names are hidden, like everywhere else."""
    names = dict.fromkeys(m.who for m in conversation.messages)
    rows = [f"{mask_contacts(n)}: {'the builder' if n in me else 'the client'}" for n in names]
    if not conversation.in_order:
        rows.append("The order of the messages is not known.")
    return "\n".join(rows)


def _message_of(point: Point, said: list[Message]) -> Message | None:
    return next((m for m in said if point.spans and m.start <= point.spans[0].start < m.end), None)


def sign(points: list[Point], conversation: Conversation, me: list[str], text: str) -> dict[str, str]:
    """Writes on each point who said it and when. Returns the builder's words that a point may be the answer to."""
    said = conversation.client(me)
    asked = {}
    for p in points:
        m = _message_of(p, said)
        if m is None:
            continue
        p.said_by, p.said_at = m.who, m.when
        i = conversation.messages.index(m)
        while i and conversation.messages[i].who not in me:
            i -= 1
        before = conversation.messages[i]
        if conversation.in_order and before.who in me:
            question = " ".join(text[before.start : before.end].split())[-500:]
            asked[p.id] = question
            if len((p.quote or "").split()) <= 3:
                # Shown to the visitor, so only the question itself.
                p.answer_to = next((s for s in reversed(re.split(r"(?<=[.!?])\s+", question)) if s.endswith("?")), question)
    return asked


_KEEP = re.compile(r"[^\W\d_]{3,}")
_EMPTY = {"not", "without", "needed", "the", "any", "and", "for", "with", "page", "section", "include", "included"}


def _key_words(statement: str) -> set[str]:
    return {w.lower().rstrip("s") for w in _KEEP.findall(statement)} - _EMPTY


def settle_by_time(points: list[Point], conversation: Conversation, me: list[str]) -> list[Span]:
    """When one person gives a new value in a later message, the later one counts, and the earlier one stays visible beside it.

    Returns the words that are settled this way, so that nobody is asked to use them again.
    """
    settled: list[Span] = []
    said = conversation.client(me)
    place = {p.id: said.index(m) for p in points if (m := _message_of(p, said))}
    for category in ONE_VALUE:
        same = [p for p in points if p.category == category and p.id in place and any(value_of(p))]
        if len({value_of(p) for p in same}) < 2 or not conversation.in_order or len({p.said_by for p in same}) > 1:
            continue
        last = max(place[p.id] for p in same)
        newest = [p for p in same if place[p.id] == last]
        if len({value_of(p) for p in newest}) > 1 or any(p.label != Label.confirmed for p in newest):
            continue  # The change itself is not clear, so the client must be asked.
        older = [p for p in same if place[p.id] < last]
        newest[0].earlier = [p.quote for p in older if p.quote and value_of(p) != value_of(newest[0])][:5]
        for p in [*older, *newest[1:]]:
            settled += p.spans
            points.remove(p)

    # "Add a blog" in one message and "no blog" in another: only the client knows which one counts.
    for no in [p for p in points if p.kind == Kind.exclusion and p.id in place]:
        words = _key_words(no.statement)
        for yes in [p for p in points if p.kind == Kind.deliverable and p.id in place]:
            if words and words <= _key_words(yes.statement) and place[no.id] != place[yes.id]:
                no.category = yes.category
                for p in (no, yes):
                    p.label, p.reason = Label.unclear, CONFLICT_REASON
    return settled
