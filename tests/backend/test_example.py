"""The saved example must be a real recording that still fits today's data shapes and rules."""

import json
from pathlib import Path

from clarify.models import AiPoint, AnalyzeResponse, BuilderResponse, Label, Question, ReplyResponse, Source
from clarify.questions import questions_for
from clarify.rules import check_points

EXAMPLE = json.loads((Path(__file__).parents[2] / "frontend" / "src" / "example.json").read_text(encoding="utf-8"))
ANALYSIS = AnalyzeResponse.model_validate(EXAMPLE["analysis"])
REPLY = ReplyResponse.model_validate(EXAMPLE["reply"])


def test_shapes_and_date():
    BuilderResponse.model_validate(EXAMPLE["builder"])
    assert [Question.model_validate(q) for q in EXAMPLE["sent"]]
    assert EXAMPLE["recorded_on"] and EXAMPLE["commit"]
    assert all(call.model.startswith("claude-") for call in ANALYSIS.ai_calls)


def test_every_quote_is_in_the_text_it_came_from():
    changes = [p.after for p in REPLY.proposals]
    assert changes
    for points, text in ((ANALYSIS.points, EXAMPLE["message"]), (changes, EXAMPLE["reply_text"])):
        for p in points:
            assert p.quote or p.label == Label.missing
            for span in p.spans:
                assert text[span.start : span.end] == p.quote


def test_todays_rules_still_confirm_the_same_points():
    confirmed = [p for p in ANALYSIS.points if p.label == Label.confirmed]
    assert confirmed
    ai_points = [AiPoint(category=p.category, kind=p.kind, statement=p.statement, quote=p.quote) for p in confirmed]
    again = check_points(EXAMPLE["message"], ai_points, source=Source.request)
    assert [p.label for p in again.points] == [Label.confirmed] * len(confirmed)
    assert [q.id for q in questions_for(ANALYSIS.points)] == [q.id for q in ANALYSIS.questions]
