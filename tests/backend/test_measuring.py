"""The words in the invented cases must really be in their messages, or the measurement would be wrong."""

import sys
from pathlib import Path

import pytest

sys.path[:0] = [str(Path(__file__).parents[1] / "ai")]

from clarify.conversation import read  # noqa: E402
from clarify.models import Point  # noqa: E402
from more_cases import MORE  # noqa: E402
from new_cases import CHATS, HINDI, SCOPE  # noqa: E402


@pytest.mark.parametrize("case", [*HINDI, *CHATS, *(c for c in MORE if "message" in c)], ids=lambda c: c["name"])
def test_every_expected_word_is_in_the_message(case):
    text = case["message"].lower()
    for key in ("yes", "no", "doubt", "never"):
        for fact in case.get(key, []):
            assert fact.rpartition(": ")[2].lower() in text, fact
    if "me" in case:
        assert set(case["me"]) < {m.who for m in read(case["message"]).messages}


@pytest.mark.parametrize("case", [*SCOPE, *(c for c in MORE if "later" in c)], ids=lambda c: c["name"])
def test_every_scope_word_is_in_the_later_message(case):
    assert [Point(**p) for p in case["brief"]]
    assert all(words in case["later"] for words in case["verdicts"])
