"""All calls to Claude. Nothing here decides a label, and no client text is ever logged.

Model ladder: the smallest model answers first. Ordinary code then looks for problems in the answer
(see quality.py). Only an answer with problems moves up, and the next larger model gets the list of
problems to repair. The answer with the fewest problems is kept. When a larger model cannot do better,
the ladder stops: the "problem" is then most likely not a mistake.
"""

import asyncio
import json
import logging
import time
from collections.abc import Callable
from typing import TypeVar

import anthropic
from anthropic import AsyncAnthropic, transform_schema
from pydantic import BaseModel, ValidationError

from . import prompts
from .builder import SIZES, AiPlan
from .models import AiExtraction, AiRequests, AiUpdates, AiVerdicts, ModelUse, Point, Question
from .settings import Settings
from .text import mask_contacts

log = logging.getLogger("clarify")
T = TypeVar("T", bound=BaseModel)


class AiUnavailable(Exception):
    def __init__(self, code: str, message: str, retryable: bool = True):
        super().__init__(code)
        self.code, self.message, self.retryable = code, message, retryable


class TryNext(AiUnavailable):
    """This model gave nothing usable, but a larger one might."""


BUSY = "The AI service is busy or not responding. Your text is safe. Please try again."
DOWN = "The AI service is unavailable right now. Your text is safe."
UNUSABLE = "The AI gave an answer we could not use, so we threw it away. Please try again."
REFUSED = "The AI declined to work on this text. Please check the text or try different wording."


class Claude:
    def __init__(self, settings: Settings, client: AsyncAnthropic | None = None):
        key = settings.anthropic_api_key
        self.settings = settings
        self.models = [m.strip() for m in settings.claude_models.split(",") if m.strip()]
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
        return self.client is not None and bool(self.models) and time.monotonic() >= self._closed_until

    def _pause(self, seconds: float) -> None:
        self._closed_until = time.monotonic() + seconds

    def _count_call(self) -> None:
        today = time.strftime("%Y-%m-%d", time.gmtime())
        if today != self._day:
            self._day, self._calls_today = today, 0
        if self._calls_today >= self.settings.ai_calls_per_day:
            raise AiUnavailable("daily_limit", "This demo has reached its AI limit for today.", retryable=False)
        self._calls_today += 1

    # ---- The ladder ----

    async def climb(
        self, job: str, trace: list[ModelUse], system: str, content: str, shape: type[T], effort: str,
        problems: Callable[[T], list[str]] = lambda _: [], start: int = 0,
    ) -> T:  # fmt: skip
        """Ask the smallest model first. Move up only when the answer is unusable or has problems."""
        if not self.client or not self.models:
            raise AiUnavailable("ai_not_configured", DOWN, retryable=False)
        if not self.ready:
            raise AiUnavailable("ai_paused", DOWN)

        best: T | None = None
        best_use: ModelUse | None = None
        notes: list[str] = []
        ends = time.monotonic() + self.settings.ai_timeout_seconds
        failure: AiUnavailable = AiUnavailable("ai_unusable", UNUSABLE)
        ladder = self.models[min(start, len(self.models) - 1) :]
        if len(ladder) == 1:
            ladder = ladder * 2  # With nothing larger to try, one more attempt can still help.
        for step, model in enumerate(ladder):
            left = ends - time.monotonic()
            if step and left < 5:
                break  # The visitor has waited long enough.
            last = step + 1 == len(ladder)
            use = ModelUse(job=job, model=model, result="used")
            ask = content
            if best is not None:
                ask += prompts.REPAIR + "\n" + prompts.wrap("problems", "\n".join(notes[:20]))
            try:
                # A model that hangs must not use up the time of the larger ones.
                answer = await self._ask(use, system, ask, shape, effort, last, left if last else min(left, 30))
            except TryNext as e:
                failure = e
                use.result = e.code
                trace.append(use)
                # Asking the same model again helps only when its answer was cut short or malformed.
                if step + 1 < len(ladder) and ladder[step + 1] == model and e.code != "ai_unusable":
                    break
                continue
            except AiUnavailable:
                if best is not None:
                    break
                raise
            trace.append(use)
            found = problems(answer)
            if best is not None and len(found) >= len(notes):
                use.result = "no better"
                break
            if best_use:
                best_use.result = f"{len(notes)} {'problem' if len(notes) == 1 else 'problems'} found"
            best, best_use, notes = answer, use, found
            if not notes:
                break
            if step + 1 < len(ladder) and ladder[step + 1] == model:
                break  # Asking the same model again would cost money without a stronger answer.
        if best is None:
            if failure.code == "ai_busy":
                self._failures += 1
                if self._failures >= 5:
                    self._failures = 0
                    self._pause(30)
            raise AiUnavailable(failure.code, failure.message, failure.retryable)
        self._failures = 0
        return best

    async def _ask(self, use: ModelUse, system: str, content: str, shape: type[T], effort: str, last: bool,
                   seconds: float) -> T:  # fmt: skip
        try:
            # When many people check at once, waiting in line must also end.
            await asyncio.wait_for(self._slots.acquire(), seconds)
        except TimeoutError:
            raise AiUnavailable("ai_busy", BUSY) from None
        try:
            self._count_call()
            response = await self._send(use.model, system, content, shape, effort, last, seconds)
        finally:
            self._slots.release()
        use.input_tokens, use.output_tokens = response.usage.input_tokens, response.usage.output_tokens
        log.info("ai job=%s model=%s stop=%s in=%s out=%s", use.job, use.model, response.stop_reason,
                 use.input_tokens, use.output_tokens)  # fmt: skip
        if response.stop_reason == "refusal":
            raise TryNext("ai_refused", REFUSED, retryable=False)
        # Any stop reason other than end_turn means the JSON may be cut short or not match.
        if response.stop_reason == "end_turn":
            texts = [block.text for block in response.content if block.type == "text"]
            try:
                return shape.model_validate_json(texts[-1])
            except (IndexError, ValidationError):
                pass
        raise TryNext("ai_unusable", UNUSABLE)

    async def _send(self, model: str, system: str, content: str, shape: type[BaseModel], effort: str, last: bool,
                    seconds: float):  # fmt: skip
        extra = {}
        if "haiku" not in model:
            # If a safety check declines a harmless request, another Claude model may answer it.
            extra = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
        # The library retries busy and network errors. Below the top of the ladder, moving up is the retry.
        client = self.client.with_options(max_retries=1 if last else 0, timeout=seconds / 2 if last else seconds)
        try:
            return await client.beta.messages.create(
                model=model,
                max_tokens=16000,
                system=system,
                messages=[{"role": "user", "content": content}],
                output_config={
                    "effort": effort,
                    "format": {"type": "json_schema", "schema": transform_schema(shape)},
                },
                **extra,
            )
        except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as e:
            log.error("ai key problem status=%s: check the API key", e.status_code)
            self._pause(60)
            raise AiUnavailable("ai_key", DOWN, retryable=False) from None
        except (anthropic.BadRequestError, anthropic.NotFoundError) as e:
            # Covers a wrong model name, and "credit balance is too low", which fails for every model.
            log.error("ai rejected the request model=%s status=%s type=%s", model, e.status_code, e.type)
            if last:
                self._pause(20)
            raise TryNext("ai_rejected", DOWN, retryable=False) from None
        except (anthropic.APIStatusError, anthropic.APIConnectionError) as e:
            log.warning("ai call failed model=%s: %s", model, type(e).__name__)
            raise TryNext("ai_busy", BUSY) from None

    # ---- The jobs ----

    async def extract(
        self, message: str, trace: list[ModelUse], problems: Callable[[AiExtraction], list[str]], people: str = ""
    ) -> AiExtraction:
        content = prompts.wrap("client_message", message)
        system = prompts.EXTRACT
        if people:
            content, system = prompts.wrap("people", people) + content, system + prompts.CONVERSATION
        return await self.climb("Find points", trace, system, content, AiExtraction, "medium", problems)

    async def supports(
        self, pairs: list[dict], text: str, trace: list[ModelUse], start: int = 0, system: str = prompts.SUPPORTS
    ) -> dict[str, bool]:
        content = prompts.wrap("client_text", text) + prompts.wrap("points", json.dumps(pairs, ensure_ascii=False, indent=1))
        ids = {p["id"] for p in pairs}
        answer = await self.climb(
            "Check meaning", trace, system, content, AiVerdicts, "low",
            lambda a: [f"There is no verdict for {i}." for i in sorted(ids - {v.id for v in a.verdicts})], start,
        )  # fmt: skip
        return {v.id: v.supported for v in answer.verdicts if v.id in ids}

    async def plan(
        self, message: str, settled: list[Point], size: str, trace: list[ModelUse],
        problems: Callable[[AiPlan], list[str]], start: int = 0,
    ) -> AiPlan:  # fmt: skip
        content = prompts.wrap("client_message", message) + prompts.wrap("settled_points", _list_points(settled))
        system = prompts.PLAN.format(size=SIZES[size])
        return await self.climb(f"Plan: {size}", trace, system, content, AiPlan, "low", problems, start)

    async def read_reply(
        self, message: str, points: list[Point], questions: list[Question], reply: str, trace: list[ModelUse],
        problems: Callable[[AiUpdates], list[str]],
    ) -> AiUpdates:  # fmt: skip
        asked = "\n".join(mask_contacts(f"{n}. {q.text} {' / '.join(q.options)}") for n, q in enumerate(questions, 1))
        content = (
            prompts.wrap("client_message", message)
            + prompts.wrap("current_points", _list_points(points, ids=True))
            + prompts.wrap("questions_we_sent", asked or "none")
            + prompts.wrap("client_reply", reply)
        )
        return await self.climb("Read reply", trace, prompts.REPLY, content, AiUpdates, "medium", problems)


    async def compare_with_brief(
        self, points: list[Point], later: str, trace: list[ModelUse], problems: Callable[[AiRequests], list[str]]
    ) -> AiRequests:
        content = prompts.wrap("brief", _list_points(points, ids=True)) + prompts.wrap("later_message", later)
        return await self.climb("Compare with the brief", trace, prompts.SCOPE, content, AiRequests, "medium", problems)

    async def covered(self, pairs: list[dict], points: list[Point], trace: list[ModelUse]) -> dict[str, bool]:
        return await self.supports(pairs, _list_points(points), trace, system=prompts.COVERED)


def _list_points(points: list[Point], ids: bool = False) -> str:
    rows = [
        {
            **({"id": p.id} if ids else {}),
            "category": p.category.value,
            "kind": p.kind.value,
            "status": p.label.value,
            "point": mask_contacts(p.statement),
        }
        for p in points
    ]
    return json.dumps(rows, ensure_ascii=False, indent=1)
