import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

sys.path[:0] = [str(Path(__file__).parents[2] / "backend")]

from clarify.ai import Claude  # noqa: E402
from clarify.main import create_app  # noqa: E402
from clarify.settings import Settings  # noqa: E402


class FakeAnthropic:
    """Stands in for the Claude library. `answers` maps an answer shape to a reply, a list of replies or an error."""

    def __init__(self, **answers):
        self.answers, self.sent = answers, []
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

    def with_options(self, **_):
        return self

    async def create(self, **request):
        self.sent.append(request)
        fields = request["output_config"]["format"]["schema"]["properties"]
        job = next(j for j, f in {"extract": "points", "supports": "verdicts", "plan": "decisions",
                                  "reply": "updates", "scope": "requests"}.items() if f in fields)  # fmt: skip
        answer = self.answers.get(job)
        if job == "supports" and answer is None:
            items = json.loads(request["messages"][0]["content"].split("<points>")[1].split("</points>")[0])
            answer = {"verdicts": [{"id": i["id"], "supported": True} for i in items]}
        if isinstance(answer, list):
            answer = answer.pop(0)
        if isinstance(answer, Exception):
            raise answer
        stop = "end_turn"
        if isinstance(answer, tuple):
            stop, answer = answer
        text = answer if isinstance(answer, str) else json.dumps(answer)
        return SimpleNamespace(
            stop_reason=stop,
            content=[SimpleNamespace(type="text", text=text)] if text else [],
            usage=SimpleNamespace(input_tokens=1, output_tokens=1),
        )


def pt(category, statement, quote, kind="detail"):
    return {"category": category, "statement": statement, "quote": quote, "kind": kind}


@pytest.fixture
def app():
    def build(fake=None, **settings):
        settings.setdefault("claude_models", "one-model")
        s = Settings(_env_file=None, anthropic_api_key="test", frontend_dist=Path("none"), **settings)
        client = TestClient(create_app(s, Claude(s, client=fake or FakeAnthropic())), raise_server_exceptions=False)
        return client

    return build
