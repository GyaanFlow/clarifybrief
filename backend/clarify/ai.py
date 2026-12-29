"""All calls to Claude. Nothing here decides a label, and no client text is ever logged."""

import asyncio
import json
import logging
import time
from typing import TypeVar

import anthropic
from anthropic import AsyncAnthropic, transform_schema
from pydantic import BaseModel, ValidationError

from . import prompts
from .builder import AiPlan, SIZES
from .models import AiExtraction, AiUpdates, AiVerdicts, Point, Question
from .settings import Settings

log = logging.getLogger("clarify")
T = TypeVar("T", bound=BaseModel)


class AiUnavailable(Exception):
    def __init__(self, code: str, message: str, retryable: bool = True):
        super().__init__(code)
        self.code, self.message, self.retryable = code, message, retryable


BUSY = "The AI service is busy or not responding. Your text is safe. Please try again."
DOWN = "The AI service is unavailable right now. Your text is safe."
UNUSABLE = "The AI gave an answer we could not use, so we threw it away. Please try again."
REFUSED = "The AI declined to work on this text. Please check the text or try different wording."


class Claude:
    def __init__(self, settings: Settings, client: AsyncAnthropic | None = None):
        key = settings.anthropic_api_key
        self.settings = settings
        # The library already retries busy and network errors twice, so we add no retry layer for those.
        self.client = client or (
            AsyncAnthropic(api_key=key.get_secret_value(), timeout=settings.ai_timeout_seconds) if key else None
        )
        self._slots = asyncio.Semaphore(settings.ai_calls_at_once)
        self._failures = 0
        self._closed_until = 0.0
        self._day = ""
        self._calls_today = 0

    @property
    def ready(self) -> bool:
        return self.client is not None and time.monotonic() >= self._closed_until

    def _pause(self, seconds: float) -> None:
        self._closed_until = time.monotonic() + seconds

    def _count_call(self) -> None:
        today = time.strftime("%Y-%m-%d", time.gmtime())
        if today != self._day:
            self._day, self._calls_today = today, 0
        if self._calls_today >= self.settings.ai_calls_per_day:
            raise AiUnavailable("daily_limit", "This demo has reached its AI limit for today.", retryable=False)
        self._calls_today += 1

    async def _ask(self, system: str, content: str, shape: type[T], effort: str) -> T:
        if self.client is None:
            raise AiUnavailable("ai_not_configured", DOWN, retryable=False)
        if not self.ready:
            raise AiUnavailable("ai_paused", DOWN)
        for attempt in (1, 2):
            self._count_call()
            async with self._slots:
                response = await self._send(system, content, shape, effort)
            log.info(
                "ai shape=%s stop=%s in=%s out=%s",
                shape.__name__, response.stop_reason, response.usage.input_tokens, response.usage.output_tokens,
            )  # fmt: skip
            if response.stop_reason == "refusal":
                raise AiUnavailable("ai_refused", REFUSED, retryable=False)
            # Any stop reason other than end_turn means the JSON may be cut short or not match.
            if response.stop_reason == "end_turn":
                texts = [block.text for block in response.content if block.type == "text"]
                try:
                    return shape.model_validate_json(texts[-1])
                except (IndexError, ValidationError):
                    log.warning("ai answer did not match shape=%s attempt=%s", shape.__name__, attempt)
        raise AiUnavailable("ai_unusable", UNUSABLE)

    async def _send(self, system: str, content: str, shape: type[BaseModel], effort: str):
        try:
            response = await self.client.beta.messages.create(
                model=self.settings.claude_model,
                max_tokens=16000,
                system=system,
                messages=[{"role": "user", "content": content}],
                output_config={
                    "effort": effort,
                    "format": {"type": "json_schema", "schema": transform_schema(shape)},
                },
                # If a safety check declines a harmless request, another Claude model may answer it.
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as e:
            log.error("ai key problem status=%s: check the API key", e.status_code)
            self._pause(60)
            raise AiUnavailable("ai_key", DOWN, retryable=False) from None
        except (anthropic.BadRequestError, anthropic.NotFoundError) as e:
            # Also covers "credit balance is too low" and a wrong model name.
            log.error("ai rejected the request status=%s type=%s", e.status_code, e.type)
            self._pause(20)
            raise AiUnavailable("ai_rejected", DOWN, retryable=False) from None
        except (anthropic.APIStatusError, anthropic.APIConnectionError) as e:
            log.warning("ai call failed: %s", type(e).__name__)
            self._failures += 1
            if self._failures >= 5:
                self._failures = 0
                self._pause(30)
            raise AiUnavailable("ai_busy", BUSY) from None
        self._failures = 0
        return response

    # ---- The four jobs ----

    async def extract(self, message: str) -> AiExtraction:
        return await self._ask(prompts.EXTRACT, prompts.wrap("client_message", message), AiExtraction, "medium")

    async def supports(self, pairs: list[dict]) -> dict[str, bool]:
        content = prompts.wrap("points", json.dumps(pairs, ensure_ascii=False, indent=1))
        answer = await self._ask(prompts.SUPPORTS, content, AiVerdicts, "low")
        return {v.id: v.supported for v in answer.verdicts}

    async def plan(self, message: str, settled: list[Point], size: str) -> AiPlan:
        content = prompts.wrap("client_message", message) + prompts.wrap("settled_points", _list_points(settled))
        return await self._ask(prompts.PLAN.format(size=SIZES[size]), content, AiPlan, "low")

    async def read_reply(
        self, message: str, points: list[Point], questions: list[Question], reply: str
    ) -> AiUpdates:
        asked = "\n".join(f"{n}. {q.text} {' / '.join(q.options)}" for n, q in enumerate(questions, 1))
        content = (
            prompts.wrap("client_message", message)
            + prompts.wrap("current_points", _list_points(points, ids=True))
            + prompts.wrap("questions_we_sent", asked or "none")
            + prompts.wrap("client_reply", reply)
        )
        return await self._ask(prompts.REPLY, content, AiUpdates, "medium")


def _list_points(points: list[Point], ids: bool = False) -> str:
    rows = [
        {
            **({"id": p.id} if ids else {}),
            "category": p.category.value,
            "kind": p.kind.value,
            "status": p.label.value,
            "point": p.statement,
        }
        for p in points
    ]
    return json.dumps(rows, ensure_ascii=False, indent=1)
