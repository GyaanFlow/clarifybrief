"""The small model goes first. A larger one is used only when code finds a problem."""

import anthropic
import pytest
from clarify.models import AiPoint
from clarify.quality import point_problems
from conftest import FakeAnthropic, pt
from test_api import status_error

TEXT = "We need a menu page by 20 March. No blog. Budget is $500."
LADDER = "claude-haiku-x,claude-sonnet-x,claude-opus-x"
FULL = [
    pt("pages", "Menu page", "a menu page", "deliverable"),
    pt("deadline", "By 20 March", "by 20 March"),
    pt("pages", "No blog", "No blog", "exclusion"),
    pt("budget", "The budget is $500", "Budget is $500"),
]


def ex(points):
    return {"in_english": True, "points": points}


def run(app, *answers, **more):
    fake = FakeAnthropic(extract=list(answers), **more)
    r = app(fake, claude_models=LADDER).post("/analyze", json={"message": TEXT})
    return r, [s["model"].split("-")[1] for s in fake.sent if "points" in s["output_config"]["format"]["schema"]["properties"]], fake


def test_good_small_answer_is_kept(app):
    r, models, fake = run(app, ex(FULL))
    assert r.status_code == 200 and models == ["haiku"]
    assert {c["model"] for c in r.json()["ai_calls"]} == {"claude-haiku-x"}
    assert "fallbacks" not in fake.sent[0]


@pytest.mark.parametrize(
    "bad",
    [
        ex([*FULL, pt("hosting", "AWS", "hosted on AWS")]),  # invented quote
        ex([*FULL[:3], pt("budget", "The budget is $900", "Budget is $500")]),  # changed number
        ex(FULL[:3]),  # left out the budget
        ex([]),
        ("max_tokens", '{"in_'),
        ("refusal", ""),
        status_error(anthropic.RateLimitError, 429),
        status_error(anthropic.NotFoundError, 404),
    ],
)
def test_a_problem_moves_up_one_step(app, bad):
    r, models, fake = run(app, bad, ex(FULL))
    assert r.status_code == 200 and models == ["haiku", "sonnet"]
    assert r.json()["rejected"] == 0 and r.json()["ai_calls"][0]["result"] != "used"
    assert fake.sent[1]["fallbacks"] == "default"


def test_the_best_answer_is_kept_when_none_is_perfect(app):
    r, models, _ = run(app, ex(FULL[:1]), ex(FULL[:3]), ex(FULL[:2]))
    assert models == ["haiku", "sonnet", "opus"] and r.json()["quotes_found"] == 3


def test_a_usable_answer_survives_a_later_failure(app):
    r, _, _ = run(app, ex(FULL[:3]), ("refusal", ""), ("refusal", ""))
    assert r.status_code == 200 and r.json()["quotes_found"] == 3


def test_bad_key_does_not_climb(app):
    r, models, _ = run(app, status_error(anthropic.AuthenticationError, 401))
    assert r.status_code == 503 and models == ["haiku"]


def test_only_disputed_points_get_a_second_opinion(app):
    first = {"verdicts": [{"id": f"p{i}", "supported": i != 1} for i in range(1, 5)]}
    second = {"verdicts": [{"id": "p1", "supported": True}]}
    r, _, fake = run(app, ex(FULL), supports=[first, second])
    assert r.json()["points"][0]["label"] == "confirmed"
    asked_again = fake.sent[2]
    assert asked_again["model"] == "claude-sonnet-x" and '"p2"' not in asked_again["messages"][0]["content"]


def test_short_greeting_does_not_climb():
    assert point_problems("Hello there", []) == 0
    assert point_problems(TEXT, [AiPoint(**p) for p in FULL]) == 0
