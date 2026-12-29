"""Word lists. Words that caused many false alarms in testing or research are left out on purpose."""

import re

from . import hindi
from .models import Category, VagueWord

_STYLE = """modern|simple|clean|professional|nice|beautiful|attractive|elegant|sleek|stylish|trendy|fancy
eye[- ]catching|user[- ]friendly|easy to use|intuitive|high[- ]quality|premium|world[- ]class|minimal|minimalist|cool
unique|classy|aesthetic|good[- ]looking|great[- ]looking|basic|standard|normal"""
_TIME = "asap|a\\.s\\.a\\.p\\.?|as soon as possible|quickly|soon|urgent|urgently|quick|early"
_COST = "cheap|affordable|reasonable|low[- ]cost|budget[- ]friendly|not too expensive"
_SCOPE = "etc|and so on|and more|the usual|usual stuff|a few|a couple of|several|some pages|various"
_LIKE = "something like|similar to|same as|just like"
_MEASURE = "fast|scalable|robust|seamless|smooth|lightweight"

_GROUPS = [
    (f"{_STYLE}|{hindi.STYLE}", hindi.STYLE_HINDI, Category.style),
    (f"{_TIME}|{hindi.TIME}", hindi.TIME_HINDI, Category.deadline),
    (f"{_COST}|{hindi.COST}", hindi.COST_HINDI, Category.budget),
    (f"{_SCOPE}|{hindi.SCOPE}", hindi.SCOPE_HINDI, Category.features),
    (f"{_LIKE}|{hindi.LIKE}", hindi.LIKE_HINDI, Category.style),
    (_MEASURE, "", Category.other),
]


def _compile(words: str, in_hindi: str) -> re.Pattern[str]:
    # Longer words first, so that "as soon as possible" wins over "soon". Bars inside brackets do not separate words.
    options = sorted(re.split(r"\|(?![^()]*\))", words.replace("\n", "|")), key=len, reverse=True)
    return re.compile(r"(?<![\w-])(?:" + "|".join(options) + r")(?![\w-])" + (f"|{hindi.script(in_hindi)}" if in_hindi else ""), re.I)


_VAGUE = [(_compile(words, in_hindi), category) for words, in_hindi, category in _GROUPS]
_NOT_VAGUE_HERE = re.compile(
    r"(?:nice to (?:meet|e-?meet|hear)|quick (?:question|note|call|chat)|clean (?:up|the)|soon after"
    r"|(?:hear|talk|speak)[^.!?\n]{0,20}soon|as early as|early (?:morning|years))",
    re.I,
)
_MEASURED = re.compile(r"\d")

HEDGES = re.compile(
    r"\b(?:maybe|perhaps|possibly|probably|might|around|about(?=\s+\W?\d)|approximately|approx|roughly|or so"
    r"|if (?:possible|budget allows|there is time|time allows|we can|needed|you can)|not (?:sure|decided|certain)"
    r"|haven'?t decided|i think|i guess|we think|thinking (?:of|about)|could be|would be (?:nice|good|great)"
    r"|ideally|hopefully|tbd|to be (?:decided|confirmed))\b|" + hindi.DOUBT,
    re.I,
)
# "About 6 hours of clips and soft music": the "about" belongs to the 6, not to the music.
NEARLY = re.compile(r"(?:about|around|approx(?:imately)?|roughly|lag ?bhag|takriban|kareeb|karib|लगभग|करीब|तकरीबन)$", re.I)
NEGATION = re.compile(r"\b(?:no|not|nothing|nobody|none|without|never|nor|neither|cannot|except|avoid|skip|\w+n['\u2019]t|dont|wont)\b|" + hindi.NO, re.I)


# The checks below look at the rest of the sentence, because a short quote can hide what the client really said.
CONDITION = re.compile(
    r"\b(?:unless|depending on|if (?:the |our |your )?(?:budget|price|cost|time)\b"
    r"|if (?:there(?:['\u2019]s| is)|we have|you have) (?:enough |any |some )?(?:time|budget|money|room)"
    r"|if it(?:['\u2019]s| is)? (?:not )?(?:too )?(?:costs?|cheap|possible|easy|expensive|affordable|free))\b[^,.;!?\n]{0,20}|(?:" + hindi.CONDITION + r")[^,.;!?\n\u0964]{0,20}",
    re.I,
)
LATER = re.compile(
    r"\b(?:later(?: on)?|in (?:the )?future|eventually|some ?day|down the line|(?:in )?(?:phase|version) (?:2|two)"
    r"|can wait|is optional|optionally)\b|" + hindi.LATER,
    re.I,
)
AFTER_HEDGE = re.compile(r"^\W*(?:would|could|might|may) be (?:\w+ )?(?:nice|good|great|useful|helpful|a bonus)\b", re.I)
REPLACED = re.compile(r"\b(?:instead of|rather than)\s+(?:[\w'-]+\s+){0,2}$", re.I)
PAST = re.compile(
    r"\b(?:used to|previously|(?:old|previous|last|current|existing) (?:web ?)?(?:site|page|app|shop|store|one) (?:had|has))\b|" + hindi.PAST,
    re.I,
)
TOO_MUCH = re.compile(r"\b(?<!not )too (?:much|high|expensive)\b|\b(?:can(?:no|['\u2019])t|cannot) afford\b|" + hindi.TOO_MUCH, re.I)
NEW_CLAUSE = re.compile(r"\b(?:but|we|i|you|it|they|just|only|please|instead|should|must)\b|[:;]|" + hindi.NEW_CLAUSE, re.I)

# In Hindi, the "no" and the doubt come after the thing: "blog nahi chahiye". A verb between them starts a new thought.
_NEAR = rf"^\W*(?:(?!(?:chahiye|chaiye|hai|hain)\b|चाहिए|है){hindi.LETTER}+\W+){{0,3}}"
NO_AFTER = re.compile(rf"{_NEAR}(?:{hindi.NO})", re.I)
DOUBT_AFTER = re.compile(rf"{_NEAR}(?P<doubt>{hindi.DOUBT})", re.I)

# Words that carry no request on their own. They are trimmed only from the ends of a leftover part.
FILLER = frozenset(
    """a an the this that these those there here it its i i'm i'd i'll i've me my we we're we'd we'll we've us our you
    your you're he she they them their hi hii hello hey dear sir madam ma'am team thanks thank thankyou thx regards best
    kind cheers sincerely namaste namaskar please pls kindly ok okay yes yeah well so just really very basically actually also and but or
    plus then as if of for to in on at by with from about into is are was were be been am do does did has have had can
    could will would shall should may must need needs want wants like looking get got let make know hope hoping much
    some any etc too now today call mail email whatsapp reach""".split()
) | hindi.FILLER


def find_vague(text: str) -> list[VagueWord]:
    skip = [m.span() for m in _NOT_VAGUE_HERE.finditer(text)]
    found: list[VagueWord] = []
    for pattern, category in _VAGUE:
        for m in pattern.finditer(text):
            if any(a <= m.start() < b for a, b in skip):
                continue
            if any(v.start < m.end() and m.start() < v.end for v in found):
                continue
            # "fast, under 2 seconds" is measurable, so it is not vague.
            if pattern is _VAGUE[-1][0] and _MEASURED.search(re.split(r"[.!?\n]", text[m.end() :])[0]):
                continue
            found.append(VagueWord(word=m.group(), start=m.start(), end=m.end(), category=category))
    return sorted(found, key=lambda v: v.start)
