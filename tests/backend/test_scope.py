from conftest import FakeAnthropic, pt


def point(i, category, statement, quote, kind="detail", label="confirmed", source="request"):
    return {"id": i, "category": category, "kind": kind, "statement": statement, "quote": quote, "label": label, "source": source}


BRIEF = [
    point("p1", "pages", "Gallery", "a gallery", "deliverable"),
    point("p2", "deadline", "Deadline: by 20 March", "by 20 March"),
    point("p3", "pages", "No blog", "No blog", "exclusion"),
    point("p4", "budget", "How much the client can spend", None, label="missing"),
    point("p5", "pages", "5 pages", None, "deliverable", source="added_by_you"),
]
LATER = ("Hi! Is the gallery with photos going well? Please add the gallery. Can you also add a blog? "
         "We need online payment, and it must be live by 10 March. Budget is $900. Make it 7 pages. Thanks!")  # fmt: skip


def ask(target, relation, *point):
    return {**pt(*point), "target_id": target, "relation": relation}


def check(app, *requests, supports=None):
    fake = FakeAnthropic(scope={"requests": list(requests)}, supports=supports)
    body = app(fake).post("/scope", json={"points": BRIEF, "later": LATER}).json()
    return {i["after"]["statement"]: i["verdict"] for i in body["items"]}, body, fake


def test_each_request_gets_a_verdict(app):
    verdicts, body, _ = check(
        app,
        ask("p1", "same", "pages", "Gallery", "add the gallery", "deliverable"),
        ask("p3", "same", "pages", "Blog", "add a blog", "deliverable"),
        ask(None, "new", "features", "Online payment", "We need online payment", "deliverable"),
        ask("p4", "same", "budget", "Budget: $900", "Budget is $900"),
        ask(None, "new", "hosting", "Hosted on AWS", "host it on AWS"),
    )
    # The brief rules out a blog, so the AI's "same" does not count.
    assert verdicts == {"Gallery": "agreed", "Blog": "changes", "Online payment": "new", "Budget: $900": "open"}
    assert [i["verdict"] for i in body["items"]] == ["changes", "new", "open", "agreed"]
    assert body["rejected"] == 1
    assert any("7 pages" in LATER[s["start"] : s["end"]] for s in body["unused"])


def test_a_new_number_or_date_is_never_agreed(app):
    verdicts, _, _ = check(
        app,
        ask("p2", "same", "deadline", "Live by 10 March", "live by 10 March"),
        ask("p5", "same", "pages", "7 pages", "Make it 7 pages", "deliverable"),
    )
    assert set(verdicts.values()) == {"changes"}


def test_agreed_needs_the_second_check(app):
    gallery = ask("p1", "same", "pages", "Gallery with photos", "the gallery with photos", "deliverable")
    for answer in ({"verdicts": [{"id": "later1-1", "supported": False}]}, ("refusal", "")):
        verdicts, _, _ = check(app, gallery, supports=answer)
        assert verdicts == {"Gallery with photos": "unsure"}


def test_an_unknown_line_of_the_brief_counts_as_new(app):
    verdicts, _, _ = check(app, ask("p99", "same", "features", "Online payment", "online payment", "deliverable"))
    assert verdicts == {"Online payment": "new"}


def test_contacts_stay_hidden(app):
    fake = FakeAnthropic(scope={"requests": []})
    app(fake).post("/scope", json={"points": BRIEF, "later": "Call 98765 43210 or me@shop.in"})
    assert "98765" not in str(fake.sent) and "shop.in" not in str(fake.sent)
