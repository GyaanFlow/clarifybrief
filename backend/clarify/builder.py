"""Builder Test: compare three whole project plans. Where they differ, the message is not clear yet."""

import re
from dataclasses import dataclass
from enum import StrEnum

from .models import AiModel, Difference, Kind, Label, Plan, Point, Question
from .rules import answers_subject

SIZES = {
    "smallest": "the smallest project that would still satisfy the client's words: only what is written, with no extras",
    "typical": "the project that a typical freelancer would assume from these words, with the few extras that are normal for this "
    "kind of client even though the message does not mention them",
    "fullest": "the fullest project that the client's words still allow: every extra that this kind of client might reasonably have "
    "expected, unless the client ruled it out",
}
NOT_DECIDED = "Not decided yet"


@dataclass(frozen=True)
class Decision:
    label: str
    question: str
    options: tuple[str, ...]
    cost: int  # Likely effect on price or deadline, 1 to 3.
    answered_by: str  # Words in a settled point that already answer this.


# One fixed list for all three plans, so that code can compare them fairly.
DECISIONS: dict[str, Decision] = {
    "client_can_edit": Decision("Client can edit the content", "After launch, do you want to change the text and pictures yourself?", ("Yes", "No, you update it"), 3, r"\bcms\b|edit|update|change .*(?:myself|ourselves)|manage"),
    "contact_form": Decision("Contact form", "Should visitors be able to send you a message through a form?", ("Yes", "No, showing my contact details is enough"), 1, r"contact form|enquiry|inquiry|contact us"),
    "online_ordering": Decision("Online ordering", "Should customers be able to place orders online?", ("Yes", "No, only show what we offer"), 3, r"order|shop|store|cart|e-?commerce|sell"),
    "online_payment": Decision("Online payment", "Should customers be able to pay online?", ("Yes", "No, they pay another way"), 3, r"pay|checkout|razorpay|stripe|upi"),
    "booking": Decision("Booking or appointments", "Should customers be able to book a time or a place online?", ("Yes", "No"), 3, r"book|appointment|reserv|schedul"),
    "user_accounts": Decision("Customer accounts", "Do your customers need to sign up and log in?", ("Yes", "No"), 3, r"log ?in|sign ?up|account|register"),
    "admin_area": Decision("Private admin area", "Do you need a private area to see orders, messages or customers?", ("Yes", "No, email is enough"), 3, r"admin|dashboard|back ?end"),
    "blog_or_news": Decision("Blog or news section", "Do you want a section where you can post news or articles?", ("Yes", "No"), 2, r"blog|news|article"),
    "gallery": Decision("Photo gallery", "Do you want a photo gallery?", ("Yes", "No"), 1, r"gallery|portfolio|photos page"),
    "reviews": Decision("Customer reviews", "Do you want to show customer reviews?", ("Yes, I will send them", "Yes, from Google or another site", "No"), 1, r"review|testimonial"),
    "search": Decision("Search", "Do visitors need a search box?", ("Yes", "No"), 2, r"search|filter"),
    "more_languages": Decision("More than one language", "Do you need it in more than one language?", ("Yes", "No, one language"), 3, r"language|translat|hindi|bilingual"),
    "live_chat": Decision("Chat with visitors", "Do you want visitors to chat with you from the site?", ("Yes, on WhatsApp", "Yes, in a chat box", "No"), 1, r"chat|whatsapp"),
    "social_media": Decision("Social media links or feeds", "Do you want to connect your social media pages?", ("Only links", "Show my latest posts", "No"), 1, r"social|instagram|facebook|youtube"),
    "newsletter": Decision("Newsletter sign-up", "Do you want to collect email addresses for a newsletter?", ("Yes", "No"), 1, r"newsletter|mailing|subscribe"),
    "logo_or_branding": Decision("Logo or branding", "Do you already have a logo and brand colours?", ("Yes, I will send them", "No, please design them", "No, and I do not need them"), 2, r"logo|brand"),
    "writing_text": Decision("Writing the text", "Who will write the text?", ("I will", "You will", "We share the work"), 2, r"\btext\b|copywrit|\bcopy\b|write|content"),
    "photography": Decision("Photos or illustrations", "Who will provide the pictures?", ("I will", "You find or make them"), 2, r"photo|picture|image|illustration"),
    "search_engine_setup": Decision("Search engine setup", "Do you want help to appear in Google search results?", ("Only the basics", "Yes, ongoing work", "No"), 2, r"\bseo\b|google|search engine"),
    "visitor_statistics": Decision("Visitor statistics", "Do you want to see how many people visit?", ("Yes", "No"), 1, r"analytic|statistic|visitor number|track"),
    "domain_and_hosting": Decision("Domain and hosting setup", "Do you already have a web address and hosting?", ("Yes, both", "Only the web address", "No, please set them up"), 2, r"domain|hosting|web address"),
    "moving_old_content": Decision("Moving existing content", "Is there an old site or file whose content must be moved?", ("Yes", "No"), 2, r"existing|old (?:site|website)|current (?:site|website)|migrat|redesign"),
    "other_systems": Decision("Connection to another system", "Must it connect to another tool that you already use?", ("Yes, I will tell you which", "No"), 3, r"integrat|connect|\bapi\b|\bcrm\b|sync"),
    "mobile_app": Decision("Mobile app", "Do you need an app from the app store, or is a website that works on phones enough?", ("Website only", "App only", "Both"), 3, r"\bapp\b|android|ios|iphone"),
    "support_after_launch": Decision("Support after launch", "Do you want help after the work is finished?", ("Yes, every month", "Only fixes for a short time", "No"), 2, r"support|maint|after launch"),
    "training": Decision("Training", "Do you want to be shown how to use it?", ("Yes", "No"), 1, r"training|teach|show me how"),
    "source_files": Decision("Editable source files", "Do you need the original editable files?", ("Yes", "No, the finished files are enough"), 1, r"source file|editable|figma|\bpsd\b|\.ai\b"),
    "several_versions": Decision("Several versions to choose from", "How many first designs do you want to choose from?", ("One", "Two or three"), 2, r"version|options|concepts|revision"),
}  # fmt: skip

DecisionKey = StrEnum("DecisionKey", {k: k for k in DECISIONS})


class AiPlan(AiModel):
    decisions: list[DecisionKey]
    page_count: int | None
    summary: str


def _settled_text(points: list[Point]) -> str:
    return "\n".join(
        f"{p.statement} {p.quote or ''}" for p in points if p.label == Label.confirmed or p.source == "added_by_you"
    )


def compare(plans: dict[str, AiPlan], points: list[Point]) -> tuple[list[Plan], list[Difference], list[Question]]:
    settled = _settled_text(points)
    excluded = "\n".join(f"{p.statement} {p.quote or ''}" for p in points if p.kind == Kind.exclusion)
    hosting_open = any(p.category == "hosting" and p.label == Label.missing for p in points)
    chosen = {size: {str(d) for d in plan.decisions} for size, plan in plans.items()}
    differences: list[Difference] = []
    questions: list[Question] = []

    for key, decision in DECISIONS.items():
        # Never show or ask about something the client has already ruled out.
        if re.search(decision.answered_by, excluded, re.I):
            for picks in chosen.values():
                picks.discard(key)
            continue
        count = sum(key in picks for picks in chosen.values())
        if count == 0:
            continue
        if count == 3:
            # Agreement is not proof: this never confirms a point.
            result = "Same in all three"
        elif re.search(decision.answered_by, settled, re.I) and not (key == "domain_and_hosting" and hosting_open):
            result = "Already answered"
        else:
            result = "Ask first" if count == 2 else "Ask later"
            questions.append(
                Question(
                    id=f"plan-{key}",
                    text=decision.question,
                    options=[*decision.options, NOT_DECIDED],
                    why="Builders could plan this differently from the same message.",
                    # Items in two plans always rank above items in one. Cost breaks ties.
                    priority=(70 if count == 2 else 30) + decision.cost * 4,
                    from_builder_test=True,
                )
            )
        yes_no = {size: "Yes" if key in chosen[size] else "No" for size in SIZES}
        differences.append(Difference(key=key, label=decision.label, result=result, **yes_no))

    pages = {size: plan.page_count for size, plan in plans.items()}
    if len(set(pages.values())) > 1:
        known = any(p.category == "pages" and p.label == Label.confirmed and answers_subject(p) for p in points)
        differences.insert(
            0,
            Difference(
                key="page_count", label="Number of pages", result="Already answered" if known else "Ask first",
                **{s: "Not stated" if n is None else str(n) for s, n in pages.items()},
            ),
        )  # fmt: skip

    order = {"Ask first": 0, "Ask later": 1, "Already answered": 2, "Same in all three": 3}
    differences.sort(key=lambda d: order[d.result])
    shown = [
        Plan(size=size, summary=plan.summary, page_count=plan.page_count,
             decisions=[DECISIONS[k].label for k in DECISIONS if k in chosen[size]])  # fmt: skip
        for size, plan in plans.items()
    ]
    return shown, differences, questions
