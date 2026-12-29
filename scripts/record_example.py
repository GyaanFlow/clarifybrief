"""Records the saved example by running one invented conversation through the real routes and the real AI.

Run from the main folder, with ANTHROPIC_API_KEY in .env: python scripts/record_example.py
The result is never edited by hand. Record it again when the data shapes or rules change.
"""

import json
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend")]

from clarify.main import create_app  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

OUT = ROOT / "frontend" / "src" / "example.json"
MESSAGE = (
    "Hi! We are a small bakery in Pune and we need a modern website by 20 March. It should have a menu page, a photo "
    "gallery and a contact form. Maybe online orders later. No blog please. I'll send the photos. Can you start ASAP?"
)
# The invented client's answers. Each is used only if its question is among the five that are sent.
ANSWERS = {
    "q-missing-budget": "Rs 60,000",
    "q-missing-done": "All pages working on my phone",
    "q-missing-approval": "I do",
    "q-missing-hosting": "No, please set them up",
    "q-missing-content": "I will",
    "plan-client_can_edit": "Yes",
    "plan-online_ordering": "No, only show what we offer",
    "plan-social_media": "Only links",
}
LAST_LINE = "Also, please finish by 5 April instead."


def main() -> None:
    client = TestClient(create_app())

    def post(path: str, **body) -> dict:
        response = client.post(path, json=body)
        if response.status_code != 200:
            sys.exit(f"{path} failed: {response.json()['error']['code']}")
        return response.json()

    analysis = post("/analyze", message=MESSAGE)
    points = analysis["points"]
    builder = post("/builder-test", message=MESSAGE, points=points)
    sent = builder["questions"][:5]
    lines = [f"{n}. {ANSWERS[q['id']]}" for n, q in enumerate(sent, 1) if q["id"] in ANSWERS]
    reply = "\n".join([*lines, LAST_LINE])
    result = post("/reply", message=MESSAGE, points=points, questions=sent, reply=reply)
    commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True, check=True)
    example = {
        "recorded_on": datetime.now(UTC).date().isoformat(), "commit": commit.stdout.strip(), "message": MESSAGE,
        "analysis": analysis, "builder": builder, "sent": sent, "reply_text": reply, "reply": result,
    }  # fmt: skip
    OUT.write_text(json.dumps(example, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"Saved {OUT.relative_to(ROOT)}: {len(points)} points, {len(sent)} questions, {len(result['proposals'])} changes")


if __name__ == "__main__":
    main()
