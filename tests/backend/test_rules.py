from datetime import date

import pytest
from clarify.models import AiPoint, Category, Label, Question, Span
from clarify.questions import merge, questions_for, repeated_in
from clarify.rules import (
    CONFLICT_REASON, add_uncovered_vague_words, check_points, mark_conflicts, missing_points, numbers_in,
    unused_parts, value_of,
)  # fmt: skip
from clarify.text import find_quote, mask_contacts
from clarify.words import find_vague

BAKERY = (
    "Hi, we need a modern website for our bakery by 20 March. It should have a menu page, a gallery and a contact "
    "form. No blog. I'll send the photos. Can you start ASAP?"
)


def label(text, category, statement, quote, kind="detail"):
    checked = check_points(text, [AiPoint(category=category, statement=statement, quote=quote, kind=kind)])
    return checked.points[0] if checked.points else None


@pytest.mark.parametrize(
    "case",
    [
        ("goal", "A website for a bakery", "website for our bakery", "deliverable"),
        ("deadline", "The deadline is 20 March", "by 20 March", "detail"),
        ("pages", "Menu page", "a menu page", "deliverable"),
        ("features", "Contact form", "a contact form", "deliverable"),
        ("content", "The client sends the photos", "I'll send the photos", "client_task"),
    ],
)
def test_clear_points_are_confirmed(case):
    point = label(BAKERY, *case)
    assert point.label == Label.confirmed, point.reason


def test_quote_ignores_only_harmless_differences():
    text = "I\u2019ll  send\nthe \u201cphotos\u201d \u2013 soon"
    (span,) = find_quote(text, "i'll send the \"photos\" -")
    assert text[span.start : span.end].startswith("I\u2019ll") and text[span.end - 1] == "\u2013"
    assert not find_quote("a cart page", "art")
    assert not find_quote("a menu page", "a menus page")
    assert not find_quote("abc", " ... ")
    assert len(find_quote("a logo and a logo", "a logo")) == 2


def test_invented_quote_is_rejected():
    checked = check_points(BAKERY, [AiPoint(category="hosting", statement="Uses AWS", quote="host on AWS", kind="detail")])
    assert checked.points == [] and checked.rejected == 1


@pytest.mark.parametrize(
    ("text", "case"),
    [
        (BAKERY, ("style", "Modern look", "modern")),
        (BAKERY, ("start_date", "Start ASAP", "start ASAP")),
        (BAKERY, ("deadline", "The deadline is 20 March 2027", "by 20 March")),
        (BAKERY, ("deadline", "The deadline is 25 March", "by 20 March")),
        ("A site with five pages", ("pages", "There are six pages", "five pages")),
        ("Finish by next Friday", ("deadline", "Finish by next Friday", "by next Friday")),
        ("Finish in two weeks", ("deadline", "Finish in two weeks", "in two weeks")),
        ("Launch on 03/04", ("deadline", "Launch on 03/04", "on 03/04")),
        ("Budget is 50k", ("budget", "The budget is 50k", "Budget is 50k")),
        ("Budget is 50k", ("budget", "The budget is ₹50,000", "Budget is 50k")),
        ("Budget is around $500", ("budget", "The budget is $500", "$500")),
        ("No blog, but maybe a news page", ("pages", "News page", "a news page", "deliverable")),
        ("We don't want a blog", ("pages", "Blog", "a blog", "deliverable")),
        ("Can you also do SEO?", ("features", "SEO", "SEO", "deliverable")),
        ("Make it the same as my friend's site", ("style", "Like the friend's site", "same as my friend's site")),
        ("An admin page if possible", ("features", "Admin page", "admin page if possible", "deliverable")),
        ("A menu page", ("pages", "No blog", "A menu page", "exclusion")),
        ("Pages: home, about etc", ("pages", "Home, about and others", "home, about etc", "deliverable")),
    ],
)
def test_doubtful_points_are_never_confirmed(text, case):
    point = label(text, *case)
    assert point.label == Label.unclear and point.reason


@pytest.mark.parametrize(
    ("text", "case"),
    [
        ("A site with five pages", ("pages", "There are 5 pages", "five pages")),
        ("Budget is 50k INR", ("budget", "The budget is INR 50,000", "Budget is 50k INR")),
        ("Budget: Rs. 50,000", ("budget", "The budget is Rs. 50,000", "Rs. 50,000")),
        ("My budget is $1,500.", ("budget", "The budget is $1500", "$1,500")),
        ("Ready by March 5th", ("deadline", "Ready by 5 March", "by March 5th")),
        ("Can you build a menu page?", ("pages", "Menu page", "a menu page", "deliverable")),
        ("It may need a gallery on 5 May", ("deadline", "Due 5 May", "on 5 May")),
        ("A modern site with a contact form", ("features", "Contact form", "a contact form", "deliverable")),
        ("Finish no later than 20 March", ("deadline", "Finish by 20 March", "no later than 20 March")),
    ],
)
def test_clear_wording_is_not_punished(text, case):
    point = label(text, *case)
    assert point.label == Label.confirmed, point.reason


def test_no_becomes_not_included():
    point = label(BAKERY, "pages", "No blog", "No blog", "deliverable")
    assert point.kind == "exclusion" and point.label == Label.confirmed


def test_two_deadlines_are_both_unclear():
    text = "Launch by 20 March. We go live on 5 April."
    points = check_points(
        text,
        [
            AiPoint(category="deadline", statement="Launch by 20 March", quote="by 20 March", kind="detail"),
            AiPoint(category="deadline", statement="Go live on 5 April", quote="on 5 April", kind="detail"),
        ],
    ).points
    mark_conflicts(points)
    assert [p.reason for p in points] == [CONFLICT_REASON] * 2


def test_vague_words_the_ai_skipped_are_added():
    points = []
    add_uncovered_vague_words(points, find_vague(BAKERY))
    assert [p.quote for p in points] == ["modern", "ASAP"]
    assert all(p.label == Label.unclear for p in points)


@pytest.mark.parametrize(
    "text", ["Nice to meet you", "Quick question for you", "A page for our cleaning business", "Fast: loads in 2 seconds"]
)
def test_false_alarms(text):
    assert find_vague(text) == []


def test_missing_list_always_runs_and_exclusions_do_not_cover_it():
    assert len(missing_points([])) == 8
    blog = label(BAKERY, "pages", "No blog", "No blog", "exclusion")
    assert Category.pages in {p.category for p in missing_points([blog])}


def test_a_logo_has_no_pages_or_hosting():
    asked = {p.category for p in missing_points([], "I need a logo for my cafe")}
    assert Category.budget in asked and not asked & {Category.pages, Category.features, Category.hosting}
    assert Category.pages in {p.category for p in missing_points([], "A website with my logo")}


def test_a_domain_alone_does_not_settle_the_hosting():
    domain = label("You will buy the domain.", "hosting", "Builder buys the domain", "You will buy the domain", "deliverable")
    points = [domain, *missing_points([domain])]
    assert Category.hosting in {p.category for p in points if p.label == Label.missing}
    asked = next(q for q in questions_for(points) if q.id == "q-missing-hosting")
    assert "web address" not in asked.text and "Only the web address" not in asked.options
    both = "We already own the domain and pay for hosting"
    assert Category.hosting not in {p.category for p in missing_points([label(both, "hosting", "Client has both", both)])}


def test_contacts_are_hidden_without_moving_text():
    text = "Mail me at a.b@shop.co.in or call +91 98765 43210 by 20 March 2027, budget 50,000"
    masked = mask_contacts(text)
    assert len(masked) == len(text)
    assert "shop" not in masked and "98765" not in masked and "43210" not in masked
    assert "20 March 2027, budget 50,000" in masked


def test_numbers():
    assert numbers_in("50k") == numbers_in("50,000") == {50000.0}
    assert numbers_in("two pages by the 20th") == {2.0, 20.0}


STYLE = Question(id="q-p2", text="You wrote “modern”. Can you send links to two examples whose style you like?")
GALLERY = Question(id="plan-gallery", text="Do you want a photo gallery?", options=["Yes", "No", "Not decided yet"])


def from_reply(reply, statement, quote, questions=(), category="features"):
    checked = check_points(
        reply, [AiPoint(category=category, statement=statement, quote=quote, kind="detail")], source="reply",
        repeated=repeated_in(reply, list(questions)),
    )  # fmt: skip
    return checked.points[0].label if checked.points else "rejected"


@pytest.mark.parametrize(
    ("reply", "statement", "quote"),
    [
        ("1. You wrote \"modern\". Can you send links to two examples whose style you like?\nLater", "Two examples",
         "two examples whose style you like"),
        ("Can you send links to two examples whose style you like? Later", "Two examples", "two examples"),
        ("2. Do you want a photo gallery?\n   a) Yes\n   b) No\n   c) Not decided yet", "A gallery", "2. Do you want a photo gallery?"),
        ("2. Do you want a photo gallery?\n   a) Yes\n   b) No\n   c) Not decided yet", "A gallery", "a) Yes"),
        ("2. Do you want a photo gallery? Yes / No / Not decided yet", "A gallery", "Yes"),
        ("2.\n3. ok", "A gallery", "2."),
    ],
)  # fmt: skip
def test_our_own_question_is_not_the_clients_word(reply, statement, quote):
    assert from_reply(reply, statement, quote, [STYLE, GALLERY]) == "rejected"


@pytest.mark.parametrize(
    ("reply", "statement", "quote"),
    [
        ("2. Do you want a photo gallery?\nYes", "A photo gallery", "Yes"),
        ("2. Do you want a photo gallery? Yes please", "A photo gallery", "Do you want a photo gallery? Yes please"),
        ("2. Yes", "A photo gallery", "2. Yes"),
        ("1. Rs 50,000", "The budget is Rs 50,000", "1. Rs 50,000"),
        ("1. 12 pages", "There are 12 pages", "1. 12 pages"),
        ("We need 3 pages", "There are 3 pages", "3 pages"),
    ],
)
def test_real_answers_still_count(reply, statement, quote):
    assert from_reply(reply, statement, quote, [STYLE, GALLERY]) == Label.confirmed


@pytest.mark.parametrize("quote", ["3. Yes", "3) Yes", "Q3. Yes", "3: Yes"])
def test_a_list_number_is_not_a_fact(quote):
    assert from_reply(quote, "There are 3 editor accounts", quote) == Label.unclear


def test_a_list_number_does_not_make_a_conflict():
    (point,) = check_points(
        "2. by 20 March", [AiPoint(category="deadline", statement="By 20 March", quote="2. by 20 March", kind="detail")],
        source="reply",
    ).points  # fmt: skip
    assert point.label == Label.confirmed
    assert value_of(point) == value_of(label(BAKERY, "deadline", "By 20 March", "by 20 March"))


def unused(text, *quotes):
    points = check_points(text, [AiPoint(category="other", statement="x", quote=q, kind="detail") for q in quotes]).points
    assert len(points) == len(quotes)
    return [text[s.start : s.end] for s in unused_parts(text, points)]


def test_unused_words_in_a_bakery_message():
    quotes = ["modern website for our bakery", "by 20 March", "a menu page", "a contact form", "No blog", "I'll send the photos"]
    assert unused(BAKERY, *quotes, "start ASAP") == ["gallery"]


def test_unused_words_in_a_yoga_message():
    text = (
        "Hey! I run a yoga studio with 3 locations. Launch by 20 March, we go live on 5 April. Budget is 50k. People "
        "should book classes and maybe pay online. Can you also do SEO? Same as my friend's site basically."
    )
    quotes = ["by 20 March", "go live on 5 April", "Budget is 50k", "book classes", "pay online", "Same as"]
    assert unused(text, *quotes) == ["run a yoga studio with 3 locations", "SEO", "friend's site"]


def test_unused_words_in_a_longer_email():
    text = (
        "Dear Asha,\n\nHope you are well. Our clinic needs a new website. Patients must see opening hours, and the logo "
        "needs redoing. Budget: Rs 50,000.\n\nThanks,\nRavi"
    )
    found = unused(text, "clinic needs a new website", "Rs 50,000")
    assert "logo needs redoing" in found and any("opening hours" in f for f in found)
    assert not any("50,000" in f or "website" in f for f in found)


def test_unused_words_keep_their_place_after_emoji_and_hidden_numbers():
    text = mask_contacts("🥐🥐 We need a menu. Call +91 98765 43210. A gallery")
    assert unused(text, "a menu") == ["gallery"]


def test_a_fully_used_message_has_no_leftovers():
    assert unused("We need a menu page, please. Thanks!", "a menu page") == []


@pytest.mark.parametrize(
    ("message", "category", "statement", "quote"),
    [
        ("We need 5-7 pages.", "pages", "5 pages", "5-7 pages"),
        ("Budget is between Rs 40,000 and Rs 60,000.", "budget", "Budget: Rs 40,000", "between Rs 40,000 and Rs 60,000"),
        ("Finish by 20 March or 5 April.", "deadline", "Deadline: 20 March", "by 20 March"),
        ("Budget is between Rs 40,000 and Rs 60,000.", "budget", "Budget: between Rs 40,000 and Rs 60,000", "between Rs 40,000 and Rs 60,000"),
        ("Budget 20 se 25 hazaar rupaye.", "budget", "Budget: 20 se 25 hazaar rupees", "20 se 25 hazaar rupaye"),
        ("Launch after 20 March.", "deadline", "Deadline: 20 March", "20 March"),
        ("Budget Rs 50000 is too much for us.", "budget", "Budget: Rs 50,000", "Budget Rs 50000"),
        ("We want a blog or a news page.", "pages", "Blog", "a blog"),
        ("If the budget allows, add a blog.", "pages", "Blog", "add a blog"),
        ("Add a blog if there is time.", "pages", "Blog", "Add a blog"),
        ("We need login, unless it costs extra.", "features", "Login", "login"),
        ("A contact form instead of a shop.", "features", "Shop", "a shop"),
        ("Our old site had a blog.", "pages", "Blog", "a blog"),
        ("A blog would be nice.", "pages", "Blog", "A blog"),
        ("I'd like a gallery in the future.", "pages", "Gallery", "a gallery"),
        ("We don't want pop-ups, ads or a blog.", "pages", "Blog", "a blog"),
        ("We don't want pop-ups, a blog or ads.", "pages", "Blog", "a blog"),
    ],
)
def test_the_rest_of_the_sentence_can_change_a_quote(message, category, statement, quote):
    kind = "detail" if category in ("budget", "deadline") else "deliverable"
    assert label(message, category, statement, quote, kind).label == Label.unclear


@pytest.mark.parametrize(
    ("message", "category", "statement", "quote", "kind"),
    [
        ("Launch on 2027-03-20.", "deadline", "Deadline: 2027-03-20", "2027-03-20", "detail"),
        ("We need 5 to 7 pages.", "pages", "5 to 7 pages", "5 to 7 pages", "deliverable"),
        ("Visitors can pay by card or UPI.", "features", "Pay by card or UPI", "pay by card or UPI", "deliverable"),
        ("We don't have a logo, but we need a gallery and a shop.", "pages", "Gallery", "a gallery", "deliverable"),
        ("We need a gallery, and if you have questions call me.", "pages", "Gallery", "a gallery", "deliverable"),
        ("Instead of a blog, we want a gallery.", "pages", "Gallery", "a gallery", "deliverable"),
        ("Our old site was slow. We need a booking page.", "pages", "Booking page", "a booking page", "deliverable"),
        ("I'll send the photos later.", "content", "The client sends the photos", "I'll send the photos", "client_task"),
    ],
)
def test_plain_requests_stay_confirmed(message, category, statement, quote, kind):
    assert label(message, category, statement, quote, kind).label == Label.confirmed


def test_launch_and_go_live_dates_conflict():
    text = "Launch by 20 March, we go live on 5 April. We can start on 1 March."
    points = check_points(text, [
        AiPoint(category="start_date", statement="Launch by 20 March", quote="Launch by 20 March", kind="detail"),
        AiPoint(category="deadline", statement="Go live on 5 April", quote="go live on 5 April", kind="detail"),
        AiPoint(category="start_date", statement="Start on 1 March", quote="start on 1 March", kind="detail"),
    ]).points  # fmt: skip
    mark_conflicts(points)
    assert [p.category for p in points] == ["deadline", "deadline", "start_date"]
    assert [p.reason for p in points] == [CONFLICT_REASON, CONFLICT_REASON, None]


def test_a_number_of_products_does_not_answer_which_pages():
    products = label("A shop with 25 products", "pages", "25 products", "25 products", "deliverable")
    assert "pages" in {p.category for p in missing_points([products])}
    pages = label("We need 5 pages", "pages", "5 pages", "5 pages", "deliverable")
    assert "pages" not in {p.category for p in missing_points([pages])}


def test_the_plans_do_not_ask_twice_about_an_unclear_point():
    unclear = label("maybe pay online", "features", "Online payment", "maybe pay online", "deliverable")
    plan = [Question(id=f"plan-{k}", text=k, from_builder_test=True) for k in ("online_payment", "gallery")]
    assert [q.id for q in merge([unclear], plan)] == ["q-p1", "plan-gallery"]


def test_the_ai_can_lower_a_label_but_never_raise_one():
    point = {"category": "features", "statement": "Online payment", "kind": "deliverable"}
    text = "We need online payment. Maybe a blog."
    asked = [AiPoint(**point, quote="online payment", standing=s) for s in ("decided", "undecided")]
    assert [p.label for p in check_points(text, asked).points] == [Label.confirmed, Label.unclear]
    blog = AiPoint(category="pages", statement="Blog", quote="Maybe a blog", kind="deliverable", standing="decided")
    assert check_points(text, [blog]).points[0].label == Label.unclear


@pytest.mark.parametrize(
    ("message", "category", "statement", "quote", "kind", "kind_after"),
    [
        ("We don't want pop-ups, ads or a newsletter.", "features", "No newsletter", "newsletter", "exclusion", "exclusion"),
        ("We have no photos, so please find some.", "content", "Find photos", "We have no photos, so please find some.", "deliverable", "deliverable"),
        ("It must have online booking. If the budget allows, add a blog.", "features", "Online booking", "It must have online booking.", "deliverable", "deliverable"),
    ],
)  # fmt: skip
def test_found_by_the_30_test_requests(message, category, statement, quote, kind, kind_after):
    point = label(message, category, statement, quote, kind)
    assert (point.label, point.kind) == (Label.confirmed, kind_after)


def test_a_vague_word_in_background_is_not_a_question():
    points = []
    add_uncovered_vague_words(points, find_vague("1 June is too early."), [Span(start=0, end=20)])
    assert points == []


@pytest.mark.parametrize(
    ("message", "category"),
    [
        ("People should book classes", "features"),
        ("Visitors should be able to search", "features"),
        ("It is for parents who must work late", "audience"),
        ("Young people should feel welcome", "audience"),
        ("The visitors are mostly students", "audience"),
    ],
)
def test_what_visitors_do_is_something_to_build(message, category):
    point = label(message, "audience", message, message)
    assert (point.category, point.kind) == (category, "deliverable" if category == "features" else "detail")


def test_a_maybe_gets_a_question_that_can_be_tapped():
    point = label("People can maybe pay online.", "features", "Online payment", "maybe pay online.", "deliverable")
    (question,) = merge([point], [])
    assert question.text == "You wrote “maybe pay online”. Do you want this in the first version?"
    assert question.options == ["Yes", "No", "Not decided yet"]


def test_a_lone_doubt_word_joins_the_amount():
    text = "We need a shop. The budget is around 80k."
    points = check_points(text, [
        AiPoint(category="budget", statement="Budget: 80k", quote="80k", kind="detail"),
        AiPoint(category="budget", statement="around", quote="around", kind="detail"),
    ]).points  # fmt: skip
    assert [p.statement for p in points] == ["Budget: 80k"]
    assert points[0].label == Label.unclear
    assert [text[s.start : s.end] for s in points[0].spans] == ["80k", "around"]


SAREE = ("Namaste ji, mujhe apni saree shop ke liye ek acchi website chahiye. Blog nahi chahiye. App shayad baad mein. "
         "Budget pachas hazaar rupaye hai. 20 March tak chahiye. Do page chahiye. Kya aap SEO bhi karte ho? Gallery ya video chahiye.")
DUKAAN = "मुझे सुंदर वेबसाइट चाहिए। ब्लॉग नहीं चाहिए। बजट ₹५०,००० है। २० मार्च तक चाहिए। संपर्क फ़ॉर्म चाहिए। ऐप शायद बाद में।"


@pytest.mark.parametrize(
    ("message", "category", "statement", "quote", "kind", "expected"),
    [
        (SAREE, "pages", "No blog", "Blog nahi chahiye", "exclusion", Label.confirmed),
        (SAREE, "pages", "No blog", "Blog", "exclusion", Label.confirmed),
        (SAREE, "pages", "Blog", "Blog", "deliverable", Label.unclear),
        (SAREE, "features", "App", "App", "deliverable", Label.unclear),
        (SAREE, "features", "SEO", "SEO bhi", "deliverable", Label.unclear),
        (SAREE, "features", "Gallery", "Gallery", "deliverable", Label.unclear),
        (SAREE, "budget", "Budget: 50,000 rupees", "Budget pachas hazaar rupaye hai", "detail", Label.confirmed),
        (SAREE, "budget", "Budget: 60,000 rupees", "Budget pachas hazaar rupaye hai", "detail", Label.unclear),
        (SAREE, "deadline", "Deadline: 20 March", "20 March tak", "detail", Label.confirmed),
        (SAREE, "pages", "2 pages", "Do page chahiye", "deliverable", Label.confirmed),
        (DUKAAN, "pages", "No blog", "ब्लॉग नहीं चाहिए", "exclusion", Label.confirmed),
        (DUKAAN, "pages", "Blog", "ब्लॉग", "deliverable", Label.unclear),
        (DUKAAN, "budget", "Budget: ₹50,000", "बजट ₹५०,००० है", "detail", Label.confirmed),
        (DUKAAN, "deadline", "Deadline: 20 March", "२० मार्च तक", "detail", Label.confirmed),
        (DUKAAN, "features", "Contact form", "संपर्क फॉर्म", "deliverable", Label.confirmed),
        (DUKAAN, "features", "App", "ऐप", "deliverable", Label.unclear),
        ("Photos baad mein bhejunga", "content", "The client sends photos later", "Photos baad mein bhejunga", "client_task", Label.confirmed),
        ("Blog nahi chahiye lekin contact form chahiye", "features", "Contact form", "contact form", "deliverable", Label.confirmed),
        ("Budget 40 se 50 hazaar rupaye", "budget", "Budget: 50 thousand rupees", "50 hazaar rupaye", "detail", Label.unclear),
        # English words that look like Hindi ones.
        ("A yoga mat shop. Customers do book a class.", "features", "Book a class", "Customers do book a class", "deliverable", Label.confirmed),
        ("Bina approves the design", "approval", "Bina approves the design", "Bina approves the design", "detail", Label.confirmed),
    ],
)  # fmt: skip
def test_hindi_and_hinglish(message, category, statement, quote, kind, expected):
    point = label(message, category, statement, quote, kind)
    assert (point.label, point.kind) == (expected, kind), point.reason


def test_hindi_words_are_never_cut_in_half():
    assert find_quote("फोटो चाहिए", "फो") == [] and find_quote("फ़ोटो", "फोटो")[0].end == 5
    assert [v.word for v in find_vague(DUKAAN)] == ["सुंदर"] and [v.word for v in find_vague(SAREE)] == ["acchi"]


def test_two_hindi_budgets_are_a_conflict():
    text = "Budget do lakh hai. Budget teen lakh hai."
    points = [label(text, "budget", s, q) for s, q in [("Rs 2 lakh", "do lakh"), ("Rs 3 lakh", "teen lakh")]]
    mark_conflicts(points)
    assert all(p.label == Label.unclear and "different" in p.reason for p in points)


@pytest.mark.parametrize(
    ("message", "category", "statement", "quote", "expected"),
    [
        ("Kal tak bata dena kitna lagega.", "budget", "Cost estimate by tomorrow", "Kal tak bata dena kitna lagega", "other"),
        ("Kitna kharcha aayega, Monday ko bata dena.", "budget", "Price by Monday", "Monday ko bata dena", "other"),
        ("5 February 2027 se pehle live ho jaye.", "start_date", "Live before 5 February 2027", "5 February 2027 se pehle live ho jaye", "deadline"),
        ("Kitna kharcha aayega, Monday ko bata dena.", "deadline", "Tell the cost by Monday", "Monday ko bata dena", "other"),
        ("How much is it if you finish by 20 March?", "deadline", "Deadline: 20 March", "finish by 20 March", "deadline"),
        ("Please send me a quote.", "budget", "The client wants a quote", "send me a quote", "other"),
        ("How much can I spend? 500 dollars.", "budget", "Budget: 500 dollars", "How much can I spend? 500 dollars", "budget"),
        ("Yes 25 March 2027 is fine.", "start_date", "Deadline: 25 March 2027", "25 March 2027", "deadline"),
        ("Start on 25 March 2027.", "start_date", "Start: 25 March 2027", "25 March 2027", "start_date"),
    ],
)
def test_a_point_goes_under_the_subject_it_really_answers(message, category, statement, quote, expected):
    point = label(message, category, statement, quote, "detail")
    assert point.category == expected
    if category == "budget" and expected == "other":
        assert "budget" in {p.category for p in missing_points([point], message)}


@pytest.mark.parametrize("text", [
    "Budget is 100000-150000 rupees", "budget 25000 30000", "20.03.2027 10:00", "1080 1920 1200 628", "Rs.100000-150000", "Budget: 65999-72499 INR",
    "₹1,00,000 - ₹1,50,000", "between 2027-03-20 and 2027-04-25", "from 20/03/2027 - 25/04/2027", "100000 – 150000", "Years 2024 2025 2026",
    "Sizes 10 20 30 40 50 60", "1000000 - 2000000", "Budget 100000-150000 रुपये", "12:00 13:00 14:30 15:45 16:00", "500000/- to 600000/-", "$10000-$15000",
])  # fmt: skip
def test_amounts_dates_and_sizes_are_never_hidden(text):
    assert mask_contacts(text) == text


@pytest.mark.parametrize("phone", [
    "9876543210", "98765 43210", "98765-43210", "+91 98765 43210", "+919876543210", "09876543210", "(555) 123-4567", "555-123-4567", "+44 20 7946 0958",
    "020 7946 0958", "+1 (415) 555-2671", "0113 496 0000", "555.123.4567", "91-9876543210", "+971 50 123 4567", "06 12 34 56 78", "+49 30 901820",
])  # fmt: skip
@pytest.mark.parametrize("around", ["Call {} today", "{}", "Rs 50000 {}", "Budget 100000-150000 rupees, phone: {}.", "by 20.03.2027 {}", "Budget? Call {} Rs 500"])
def test_phone_numbers_stay_hidden(phone, around):
    masked = mask_contacts(around.format(phone))
    assert masked == around.format("•" * len(phone))


def test_a_quote_with_hidden_words_is_never_confirmed():
    text = "Send enquiries to shop@example.com please"
    checked = check_points(mask_contacts(text), [AiPoint(category="features", kind="detail", statement="Enquiries go to ••••••••••••••••", quote="Send enquiries to ••••••••••••••••")], original=text)
    [p] = checked.points
    assert p.label == Label.unclear and "phone number or an email" in p.reason
    assert p.statement == "Enquiries go to shop@example.com" and p.quote == "Send enquiries to shop@example.com"


@pytest.mark.parametrize("when,why", [
    ("31 February", "does not exist"), ("February 30th", "does not exist"), ("29 February 2027", "does not exist"), ("31/04/2027", "does not exist"),
    ("2027-13-05", "does not exist"), ("31 अप्रैल", "does not exist"), ("20 March 2024", "in the past"), ("March 2024", "in the past"),
    ("15/08/2026", "in the past"), ("2026-12-01", "in the past"), ("1 January, 2026", "in the past"),
    ("29 February", None), ("29 February 2028", None), ("20 March", None), ("20 March 2027", None), ("March 2027", None), ("March 20, 2027", None),
    ("29 December 2026", None), ("28 December 2026", None), ("first week of May", None), ("1 June 10 am", None), ("25/12/2027", None), ("20 March tak", None),
])  # fmt: skip
def test_impossible_and_past_dates_are_unclear(when, why, monkeypatch):
    monkeypatch.setattr("clarify.rules.today", lambda: date(2026, 12, 29))
    p = label(f"We need it live by {when}.", "deadline", f"Deadline: by {when}", f"live by {when}")
    assert (why in (p.reason or "")) if why else p.label == Label.confirmed, p.reason


def test_a_bullet_that_the_client_typed_is_not_a_hidden_word():
    text = "• Menu page\n• Gallery"
    [p] = check_points(mask_contacts(text), [AiPoint(category="pages", kind="deliverable", statement="Menu page", quote="• Menu page")], original=text).points
    assert p.label == Label.confirmed


def test_a_word_repeated_very_often_does_not_break_a_point():
    p = label("menu " * 900, "pages", "Menu page", "menu", "deliverable")
    assert len(p.spans) == 50


@pytest.mark.parametrize("text,quote,category", [
    ("Please tell me by Friday what it would cost.", "by Friday", "other"),
    ("How much would that be? Please answer by Tuesday.", "answer by Tuesday", "other"),
    ("Pehle aap batao kitna lagega, kal shaam tak", "kal shaam tak", "other"),
    ("Send me a quote by Monday.", "by Monday", "other"),
    ("How much is it? Tell me soon. We need the site by 3 May.", "by 3 May", "deadline"),
    ("Tell me the price, and we need the site by 3 May.", "by 3 May", "deadline"),
    ("Let me know if you can finish by 3 May.", "finish by 3 May", "deadline"),
    ("Please get back to us. The site should be online before 20 May.", "online before 20 May", "deadline"),
])  # fmt: skip
def test_a_date_for_our_price_is_not_the_deadline(text, quote, category):
    assert label(text, "deadline", quote, quote).category == category


def test_two_amounts_side_by_side_are_not_one_budget():
    assert label("Budget 25000 30000 INR", "budget", "Budget: 25000 30000 INR", "25000 30000 INR").label == Label.unclear


@pytest.mark.parametrize("text,work,asked", [
    ("Translate our manual to Tamil.", "writing", False), ("Edit our wedding film.", "media", False), ("A poster for our online shop", "design", False),
    ("Design a website for us.", "design", True), ("An app for tutors", "app", True), ("Merge three Excel files", "software", True), ("Anything", None, True),
])  # fmt: skip
def test_pages_and_hosting_are_asked_only_when_they_make_sense(text, work, asked):
    missing = {p.category: p.statement for p in missing_points([], text, work)}
    assert all((c in missing) == asked for c in (Category.pages, Category.features, Category.hosting)) and Category.budget in missing
    if work == "app":
        assert "screens" in missing[Category.pages]


def test_invisible_words_never_reach_the_ai():
    secret = "".join(chr(0xE0000 + ord(c)) for c in "budget is $9")
    text = f"We need a menu{secret} page \u202eevil\u202c."
    masked = mask_contacts(text)
    assert len(masked) == len(text) and not any(ord(c) >= 0xE0000 or c in "\u202e\u202c" for c in masked)
    assert find_quote(masked, "a menu page")


def test_a_question_about_long_answers_can_be_sent_back():
    points = [label(f"Budget: {'x' * 700} ${n}", "budget", "Budget", f"Budget: {'x' * 700} ${n}") for n in (500, 900)]
    mark_conflicts(points)
    [q] = [q for q in questions_for(points) if q.id.startswith("q-conflict")]
    assert Question(**q.model_dump()) and len(q.text) <= 600


def test_about_belongs_to_its_own_number():
    text = "We have about 6 hours of clips and want a film of 20 minutes with soft music, about 5 pages."
    assert label(text, "style", "Soft music", "soft music").label == Label.confirmed
    assert label(text, "content", "About 6 hours of clips", "about 6 hours of clips").label == Label.unclear
    assert label(text, "pages", "5 pages", "5 pages").label == Label.unclear
    assert label("Maybe 3 pages and a blog", "features", "Blog", "a blog", "deliverable").label == Label.unclear


def test_a_way_to_pay_is_not_a_budget():
    assert label("Payment stays in cash.", "budget", "Payment in cash", "Payment stays in cash").category == Category.other
    assert label("Budget is cash only, $500.", "budget", "Budget: $500", "$500").category == Category.budget
    assert label("Cheap please, pay by card", "budget", "Cheap", "Cheap please").category == Category.budget


def test_nothing_else_is_a_clear_no():
    assert label("Nothing else should change.", "other", "Nothing else changes", "Nothing else should change", "exclusion").label == Label.confirmed


def test_the_kind_of_phone_does_not_answer_hosting():
    p = label("android only for now", "hosting", "Android only for now", "android only for now")
    assert Category.hosting in {m.category for m in missing_points([p], "an app")}


def test_a_wish_for_later_is_never_hidden_as_background():
    text = "Perhaps an Android app later. We had perhaps 20 visitors."
    wish = AiPoint(category="features", kind="deliverable", statement="Android app", quote="Perhaps an Android app later", standing="background")
    news = AiPoint(category="other", kind="detail", statement="20 visitors", quote="We had perhaps 20 visitors", standing="background")
    checked = check_points(text, [wish, news])
    assert [p.label for p in checked.points] == [Label.unclear] and len(checked.background) == 1
