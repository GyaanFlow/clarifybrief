"""Data shapes shared by the website, the rules and the AI calls."""

from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator

MAX_MESSAGE = 5000


class Category(StrEnum):
    goal = "goal"
    audience = "audience"
    pages = "pages"
    features = "features"
    content = "content"
    style = "style"
    start_date = "start_date"
    deadline = "deadline"
    budget = "budget"
    hosting = "hosting"
    approval = "approval"
    done = "done"
    other = "other"


class Kind(StrEnum):
    deliverable = "deliverable"
    client_task = "client_task"
    exclusion = "exclusion"
    detail = "detail"


class Label(StrEnum):
    confirmed = "confirmed"
    unclear = "unclear"
    missing = "missing"


class Standing(StrEnum):
    """What the AI thinks of a point. It can only lower a label: "decided" gives a point no advantage."""

    decided = "decided"
    undecided = "undecided"
    background = "background"  # Not a request: news about the client, an old value, or an order to the AI.


class Source(StrEnum):
    request = "request"
    reply = "reply"
    added_by_you = "added_by_you"


# ---- What the AI may return. It has no label field on purpose. ----


def _all_required(schema: dict) -> None:
    schema["required"] = list(schema["properties"])  # The AI may skip a property that is not required.


class AiModel(BaseModel):
    model_config = ConfigDict(extra="forbid", json_schema_extra=_all_required)


class AiPoint(AiModel):
    category: Category
    statement: str
    quote: str
    kind: Kind
    standing: Standing = Standing.decided

    # Smaller models can return a listed value in different capitals.
    @field_validator("category", "kind", "standing", mode="before")
    @classmethod
    def lower(cls, value):
        return value.lower() if isinstance(value, str) else value


class Work(StrEnum):
    """What kind of thing is being made. It decides only which questions make sense."""

    website = "website"
    app = "app"
    software = "software"  # A script, a spreadsheet, an automation or a change to one.
    design = "design"  # A logo, a poster, cards or anything printed.
    media = "media"  # Video, sound or photos.
    writing = "writing"  # Text or a translation.
    other = "other"


class AiExtraction(AiModel):
    known_language: bool
    work: Work = Work.website
    points: list[AiPoint]

    @field_validator("work", mode="before")
    @classmethod
    def lower(cls, value):
        return value.lower() if isinstance(value, str) else value


class AiVerdict(AiModel):
    id: str
    supported: bool


class AiVerdicts(AiModel):
    verdicts: list[AiVerdict]


class AiUpdate(AiPoint):
    target_id: str | None
    question_number: int | None


class AiUpdates(AiModel):
    updates: list[AiUpdate]


class Relation(StrEnum):
    same = "same"
    new = "new"
    changes = "changes"


class AiRequest(AiPoint):
    target_id: str | None
    relation: Relation


class AiRequests(AiModel):
    requests: list[AiRequest]


# ---- What the website sends and receives. ----


class Span(BaseModel):
    start: int
    end: int


class Point(BaseModel):
    id: str = Field(max_length=60)
    category: Category
    kind: Kind = Kind.detail
    statement: str = Field(max_length=1000)
    quote: str | None = Field(default=None, max_length=MAX_MESSAGE)
    spans: list[Span] = Field(default_factory=list, max_length=50)
    label: Label
    source: Source = Source.request
    reason: str | None = Field(default=None, max_length=500)
    answer_to: str | None = Field(default=None, max_length=600)  # The question, when the quote is only a short answer.
    # Only for a pasted conversation.
    said_by: str | None = Field(default=None, max_length=60)
    said_at: str | None = Field(default=None, max_length=40)
    earlier: list[str] = Field(default_factory=list, max_length=5)  # What the same person said before changing their mind.


class VagueWord(BaseModel):
    word: str
    start: int
    end: int
    category: Category


class Question(BaseModel):
    id: str = Field(max_length=80)
    text: str = Field(max_length=600)
    options: list[str] = Field(default_factory=list, max_length=8)
    why: str = Field(default="", max_length=400)
    priority: int = 0
    from_builder_test: bool = False


class ModelUse(BaseModel):
    """One AI call, so that the visitor can see which model did the work and what it used."""

    job: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    result: str  # "used", or why the next model was tried.


class Person(BaseModel):
    name: str
    messages: int
    sample: str


class ConversationRequest(BaseModel):
    message: str = Field(max_length=100_000)


class ConversationResponse(BaseModel):
    people: list[Person]  # Empty when the text is one message.


# The names on the builder's side of a pasted conversation. None means that the text is one message from the client.
Me = Annotated[list[Annotated[str, Field(max_length=60)]] | None, Field(max_length=50)]


class AnalyzeRequest(BaseModel):
    # Length is checked in the route, so the visitor gets a friendly message.
    message: str = Field(max_length=100_000)
    me: Me = None


class AnalyzeResponse(BaseModel):
    points: list[Point]
    vague_words: list[VagueWord]
    questions: list[Question]
    unused: list[Span] = Field(default_factory=list)  # Client words that no point covers.
    background: list[Span] = Field(default_factory=list)  # The part of `unused` that the AI read as background.
    quotes_found: int
    rejected: int
    meaning_checked: bool
    notice: str | None = None
    ai_calls: list[ModelUse] = Field(default_factory=list)


class BuilderRequest(BaseModel):
    message: str = Field(max_length=100_000)
    me: Me = None
    points: list[Point] = Field(max_length=150)


class Plan(BaseModel):
    size: str
    summary: str
    page_count: int | None
    decisions: list[str]


class Difference(BaseModel):
    key: str
    label: str
    smallest: str
    typical: str
    fullest: str
    result: str


class BuilderResponse(BaseModel):
    plans: list[Plan]
    differences: list[Difference]
    questions: list[Question]
    ai_calls: list[ModelUse] = Field(default_factory=list)


class ReplyRequest(BaseModel):
    message: str = Field(max_length=100_000)
    me: Me = None
    reply: str = Field(max_length=100_000)
    points: list[Point] = Field(max_length=150)
    questions: list[Question] = Field(default_factory=list, max_length=60)


class Proposal(BaseModel):
    id: str
    before: Point | None
    after: Point
    conflict: bool = False


class ReplyResponse(BaseModel):
    proposals: list[Proposal]
    rejected: int
    meaning_checked: bool
    ai_calls: list[ModelUse] = Field(default_factory=list)


class Verdict(StrEnum):
    agreed = "agreed"  # The brief already covers it.
    changes = "changes"  # It differs from something agreed.
    new = "new"  # Nothing in the brief covers it.
    open = "open"  # It is about something that the brief still lists as open.
    unsure = "unsure"  # The AI called it agreed, but the check did not.


class ScopeRequest(BaseModel):
    points: list[Point] = Field(max_length=150)
    later: str = Field(max_length=100_000)


class ScopeItem(BaseModel):
    id: str
    verdict: Verdict
    before: Point | None
    after: Point


class ScopeResponse(BaseModel):
    items: list[ScopeItem]
    unused: list[Span]
    rejected: int
    ai_calls: list[ModelUse] = Field(default_factory=list)


class ErrorBody(BaseModel):
    code: str
    message: str
    request_id: str
    retryable: bool
    vague_words: list[VagueWord] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    error: ErrorBody
