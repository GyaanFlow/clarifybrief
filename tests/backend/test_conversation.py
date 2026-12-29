import json

import pytest
from clarify.conversation import FIRST_PART, client_view, read
from clarify.text import find_quote
from conftest import FakeAnthropic, pt

CHAT = """[10:02, 05/01/2027] Priya: Hi! We need a website for our bakery
with a menu page. Budget is Rs 40,000.
[10:05, 05/01/2027] Gaurav: Sure! I can add online ordering for Rs 90,000. Do you want a blog?
[10:06, 05/01/2027] Priya: No
[10:07, 05/01/2027] Gaurav: How many pages?
[10:09, 05/01/2027] Priya: 5
[18:30, 06/01/2027] Priya: Budget can go up to Rs 60,000
"""


@pytest.mark.parametrize(
    ("text", "names"),
    [
        (CHAT, ["Priya", "Gaurav"]),
        ("15/01/27, 10:30 am - Messages and calls are end-to-end encrypted. Tap to learn more.\n"
         "15/01/27, 10:31 am - Priya: Hi\n15/01/27, 10:32\u202fam - +91 98765 43210: <Media omitted>\n"
         "15/01/27, 10:33 am - +91 98765 43210: a page: about us", ["Priya", "+91 98765 43210"]),
        ("\u200e[15/01/2027, 10:30:45 AM] Priya: Hi\n[15/01/2027, 10:31:00 AM] ~ Dev Co: Hello", ["Priya", "~ Dev Co"]),
        ("[15.01.27, 10:30:45] Priya: Hi", ["Priya"]),
        ("Priya: We need a site\nMe: Which pages?\nPriya: Home and contact", ["Priya", "Me"]),
        ("From: Priya <p@x.in>\nTo: g@x.in\nSubject: Site\n\nWe need a site.\n\nFrom: Arjun\nAnd a blog.", ["Priya", "Arjun"]),
        ("Thanks!\n[10:02, 05/01/2027] Priya: Hi", [FIRST_PART, "Priya"]),
    ],
)  # fmt: skip
def test_who_takes_part(text, names):
    assert [p.name for p in read(text).people(text)] == names


@pytest.mark.parametrize(
    "text",
    [
        "Build a modern website quickly",
        "Budget: 50k\nDeadline: 20 March\nPages: 5\nBudget: maybe 60k",
        "Hi,\nwe need this:\nHome: a photo\nAbout: our story\nHome: a map",
        "From: Priya\nWe need a site by 20 March.",
        "Meeting on 15/01/2027, 10:30 at our office - bring samples: tea and coffee",
    ],
)
def test_one_message_is_not_a_conversation(text):
    assert read(text) is None


def test_the_view_keeps_every_position_and_hides_the_builder():
    talk = read(CHAT)
    view = client_view(CHAT, talk.client(["Gaurav"]))
    assert len(view) == len(CHAT) and "ordering" not in view and "Priya" not in view and "05/01" not in view
    at = view.index("Rs 60,000")
    assert CHAT[at : at + 9] == "Rs 60,000"
    assert find_quote(view, "No 5") == []


def points(*rows):
    return {"known_language": True, "points": list(rows)}


CHAT_POINTS = points(
    pt("pages", "Menu page", "a menu page", "deliverable"),
    pt("budget", "Budget: Rs 40,000", "Budget is Rs 40,000"),
    pt("features", "Online ordering for Rs 90,000", "online ordering for Rs 90,000", "deliverable"),
    pt("pages", "No blog", "No", "exclusion"),
    pt("pages", "5 pages", "5", "deliverable"),
    pt("budget", "Budget: up to Rs 60,000", "Budget can go up to Rs 60,000"),
)


def test_a_conversation_end_to_end(app):
    fake = FakeAnthropic(extract=CHAT_POINTS)
    body = app(fake).post("/analyze", json={"message": CHAT, "me": ["Gaurav"]}).json()
    found = {p["statement"]: p for p in body["points"] if p["label"] != "missing"}
    assert "Online ordering for Rs 90,000" not in found and body["rejected"] == 1
    assert found["No blog"]["label"] == "confirmed" and found["No blog"]["answer_to"] == "Do you want a blog?"
    assert found["5 pages"]["label"] == "confirmed" and found["5 pages"]["answer_to"] == "How many pages?"
    # The later budget counts, and the earlier one stays visible.
    assert "Budget: Rs 40,000" not in found
    new = found["Budget: up to Rs 60,000"]
    assert (new["label"], new["earlier"], new["said_by"], new["said_at"]) == ("confirmed", ["Budget is Rs 40,000"], "Priya", "18:30, 06/01/2027")
    assert not [s for s in body["unused"] if "blog" in CHAT[s["start"] : s["end"]] or "40,000" in CHAT[s["start"] : s["end"]]]
    assert "Gaurav: the builder" in fake.sent[0]["messages"][0]["content"]
    # The second check hears that the change is meant, and is not asked about the old value.
    second = fake.sent[1]["messages"][0]["content"].split("<points>")[1].split("</points>")[0]
    assert "This later message replaces it" in second and '"Budget: Rs 40,000"' not in second


def test_only_the_same_person_can_change_a_value(app):
    chat = CHAT.replace("[18:30, 06/01/2027] Priya", "[18:30, 06/01/2027] Arjun")
    body = app(FakeAnthropic(extract=CHAT_POINTS)).post("/analyze", json={"message": chat, "me": ["Gaurav"]}).json()
    assert [p["label"] for p in body["points"] if p["category"] == "budget"] == ["unclear", "unclear"]


def test_a_doubtful_change_does_not_replace_anything(app):
    chat = CHAT.replace("Budget can go", "Maybe the budget can go")
    answer = points(CHAT_POINTS["points"][1], pt("budget", "Budget: up to Rs 60,000", "Maybe the budget can go up to Rs 60,000"))
    body = app(FakeAnthropic(extract=answer)).post("/analyze", json={"message": chat, "me": ["Gaurav"]}).json()
    assert [p["label"] for p in body["points"] if p["category"] == "budget"] == ["unclear", "unclear"]


def test_yes_and_no_in_different_messages_is_a_question(app):
    chat = "Priya: Please add a blog\nGaurav: OK\nPriya: Actually no blog"
    answer = points(pt("pages", "Blog", "a blog", "deliverable"), pt("features", "No blog", "no blog", "exclusion"))
    body = app(FakeAnthropic(extract=answer)).post("/analyze", json={"message": chat, "me": ["Gaurav"]}).json()
    assert [p["label"] for p in body["points"] if "blog" in p["statement"].lower()] == ["unclear", "unclear"]
    assert "Which one is right?" in " ".join(q["text"] for q in body["questions"])


def test_the_other_steps_never_see_the_builders_words(app):
    plan = {"decisions": ["contact_form"], "page_count": 3, "summary": "A plan."}
    fake = FakeAnthropic(plan=plan, reply={"updates": []})
    client = app(fake)
    base = {"message": CHAT, "me": ["Gaurav"], "points": []}
    assert client.post("/builder-test", json=base).status_code == 200
    assert client.post("/reply", json={**base, "reply": "Yes"}).status_code == 200
    sent = json.dumps([r["messages"] for r in fake.sent])
    assert "menu page" in sent and "90,000" not in sent


def test_limits_and_wrong_choices(app):
    client = app(FakeAnthropic(extract=points(pt("goal", "A site", "a site"))))
    def code(message, me=None):
        return client.post("/analyze", json={"message": message, "me": me}).json().get("error", {}).get("code")
    assert code(CHAT, ["Gaurav", "Priya"]) == "no_client"
    assert code("a" * 5001) == "too_long" and code("a" * 12_001, []) == "too_long"
    long = "[10:05, 05/01/2027] Gaurav: " + "words " * 1500 + "\n[10:06, 05/01/2027] Priya: we need a site"
    assert code(long, ["Gaurav"]) is None and code(long, ["Priya"]) == "too_long"
    assert client.post("/conversation", json={"message": CHAT}).json()["people"][1] == {
        "name": "Gaurav", "messages": 2, "sample": "Sure! I can add online ordering for Rs 90,000. Do you want a blog?"}  # fmt: skip
    assert client.post("/conversation", json={"message": "Build a site"}).json() == {"people": []}
