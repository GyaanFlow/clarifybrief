"""Runs the real website, routes and rules with a stand-in for Claude. For browser tests only."""

import sys
from pathlib import Path

import uvicorn

ROOT = Path(__file__).parents[2]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "tests" / "backend")]

from clarify.ai import Claude  # noqa: E402
from clarify.main import create_app  # noqa: E402
from clarify.settings import Settings  # noqa: E402
from conftest import FakeAnthropic, pt  # noqa: E402

ANSWERS = {
    "bakery": {
        "known_language": True,
        "points": [
            pt("goal", "Website for a bakery", "website for our bakery", "deliverable"),
            pt("style", "Modern", "modern"),
            pt("deadline", "Deadline: by 20 March", "by 20 March"),
            pt("pages", "Menu page", "a menu page", "deliverable"),
            pt("features", "Contact form", "a contact form", "deliverable"),
            pt("pages", "No blog", "No blog", "exclusion"),
            pt("content", "The client sends the photos", "I'll send the photos", "client_task"),
            pt("start_date", "Start ASAP", "start ASAP"),
            pt("hosting", "Hosted on AWS", "hosted on AWS"),
        ],
    },
    "chat": {
        "known_language": True,
        "points": [
            pt("pages", "Menu page", "a menu page", "deliverable"),
            pt("budget", "Budget: Rs 40,000", "Budget is Rs 40,000"),
            pt("features", "Online ordering", "online ordering", "deliverable"),
            pt("pages", "No blog", "No", "exclusion"),
            pt("budget", "Budget: Rs 60,000", "Rs 60,000 is fine too"),
        ],
    },
    "nothing": {"known_language": True, "points": []},
}
PLANS = {
    "smallest": ["contact_form"],
    "typical": ["contact_form", "client_can_edit"],
    "fullest": ["contact_form", "client_can_edit", "online_ordering"],
}
REPLY = {
    "updates": [
        {"target_id": "missing-budget", "question_number": None, **pt("budget", "Budget: $900", "Budget is $900")},
        {"target_id": "p3", "question_number": None, **pt("deadline", "Deadline: 5 April", "by 5 April")},
    ]
}


SCOPE = {
    "requests": [
        {"target_id": None, "relation": "new", **pt("features", "Online ordering", "add online ordering", "deliverable")},
        {"target_id": "p3", "relation": "same", **pt("deadline", "Live by 10 March", "live by 10 March")},
        {"target_id": "p5", "relation": "same", **pt("features", "Contact form", "keep the contact form", "deliverable")},
    ]
}


class Scripted(FakeAnthropic):
    async def create(self, **request):
        text, fields = request["messages"][0]["content"], request["output_config"]["format"]["schema"]["properties"]
        self.answers = {"plan": None, "reply": REPLY, "extract": ANSWERS["chat" if "<people>" in text else "bakery" if "bakery" in text else "nothing"],
                        "scope": SCOPE}
        if "planned for 1 June" in text:
            old = pt("deadline", "Deadline: 1 June", "Our old site was planned for 1 June") | {"standing": "background"}
            self.answers["extract"] = {"known_language": True, "points": [*ANSWERS["bakery"]["points"], old]}
        if "BROKEN" in text:
            self.answers["extract"] = ("refusal", "")
        if "decisions" in fields:
            size = next((s for s in PLANS if f"the {s} project" in request["system"]), "typical")
            self.answers["plan"] = {"decisions": PLANS[size], "page_count": 3, "summary": f"The {size} plan."}
        return await super().create(**request)


if __name__ == "__main__":
    settings = Settings(_env_file=None, anthropic_api_key="test", claude_models="claude-haiku-5-5",
                        requests_per_10_minutes=1000, ai_calls_per_day=10_000)  # fmt: skip
    uvicorn.run(create_app(settings, Claude(settings, client=Scripted())), port=8123, log_level="warning")
