"""Web routes only. The work happens in service.py and rules.py."""

import ipaddress
import logging
import time
import uuid
from collections import defaultdict, deque
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import conversation, service
from .ai import AiUnavailable, Claude
from .models import (
    MAX_MESSAGE, AnalyzeRequest, AnalyzeResponse, BuilderRequest, BuilderResponse, ConversationRequest,
    ConversationResponse, ErrorBody, ErrorResponse,
    ReplyRequest, ReplyResponse, ScopeRequest, ScopeResponse, VagueWord,
)  # fmt: skip
from .settings import Settings, get_settings
from .words import find_vague

log = logging.getLogger("clarify")
MAX_BODY = 600_000


class BadInput(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(code)
        self.code, self.message = code, message


class RateLimit:
    """Counts recent requests per visitor in memory. Nothing is written to disk."""

    MOST = 10_000

    def __init__(self, limit: int, seconds: float = 600):
        self.limit, self.seconds = limit, seconds
        self.seen: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, who: str) -> bool:
        now = time.monotonic()
        if len(self.seen) >= self.MOST and who not in self.seen:
            fresh = {k: v for k, v in self.seen.items() if v and now - v[-1] < self.seconds}
            # If nobody can be forgotten, the older half goes, so that neither memory nor time grows without end.
            self.seen = defaultdict(deque, fresh if len(fresh) < self.MOST else list(fresh.items())[self.MOST // 2 :])
        times = self.seen[who]
        while times and now - times[0] > self.seconds:
            times.popleft()
        if len(times) >= self.limit:
            return False
        times.append(now)
        return True


def _visitor(address: str) -> str:
    """One home or phone owns a whole block of IPv6 addresses, so the block counts as one visitor."""
    try:
        ip = ipaddress.ip_address(address.strip())
    except ValueError:
        return address.strip()[:60]
    if ip.version == 6 and ip.ipv4_mapped:
        return str(ip.ipv4_mapped)
    return str(ipaddress.ip_network((ip, 64), strict=False)) if ip.version == 6 else str(ip)


def _error(request: Request, status: int, code: str, message: str, retryable: bool = False,
           vague: list[VagueWord] | None = None) -> JSONResponse:  # fmt: skip
    body = ErrorBody(code=code, message=message, request_id=getattr(request.state, "id", "-"),
                     retryable=retryable, vague_words=vague or [])  # fmt: skip
    return JSONResponse(ErrorResponse(error=body).model_dump(mode="json"), status_code=status)


def _text(value: str, what: str) -> str:
    if not value.strip():
        raise BadInput("empty", f"Paste {what} first.")
    if len(value) > MAX_MESSAGE:
        raise BadInput("too_long", f"This is {len(value):,} characters. The limit is {MAX_MESSAGE:,}.")
    return value


def _project(value: str, me: list[str] | None) -> str:
    """The first message, or a whole conversation. The client's own part has the same limit in both."""
    if me is None:
        if len(value) > MAX_MESSAGE:
            raise BadInput("too_long", f"One message can have {MAX_MESSAGE:,} characters, and this has {len(value):,}. "
                           f"A chat with names can have {conversation.MAX_CONVERSATION:,}.")  # fmt: skip
        return _text(value, "your client's message")
    if len(value) > conversation.MAX_CONVERSATION:
        raise BadInput("too_long", f"A conversation can have {conversation.MAX_CONVERSATION:,} characters, and this has {len(value):,}.")
    said = service.clients_words(value, me)
    if not said.strip():
        raise BadInput("no_client", "Nobody is left on the client's side. Choose only yourself and your team.")
    if len(said) > MAX_MESSAGE:
        raise BadInput("too_long", f"The client's part has {len(said):,} characters. The limit is {MAX_MESSAGE:,}. "
                       "Paste only the part about this project.")  # fmt: skip
    return value


def create_app(settings: Settings | None = None, claude: Claude | None = None) -> FastAPI:
    settings = settings or get_settings()
    claude = claude or Claude(settings)
    limiter = RateLimit(settings.requests_per_10_minutes)
    daily = RateLimit(settings.requests_per_day, 86_400)
    app = FastAPI(title="ClarifyBrief", docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        request.state.id = uuid.uuid4().hex[:12]
        started = time.perf_counter()
        response = None
        if request.method == "POST":
            who = request.headers.get(settings.client_ip_header, "") if settings.client_ip_header else ""
            who = _visitor(who or (request.client.host if request.client else "unknown"))
            size = request.headers.get("content-length", "")
            if not size.isdigit() or int(size) > MAX_BODY:
                response = _error(request, 413, "too_large", "This request is too large.")
            elif not limiter.allow(who):
                response = _error(request, 429, "too_many", "Too many requests. Please wait a few minutes.", True)
            elif request.url.path != "/conversation" and not daily.allow(who):
                response = _error(request, 429, "too_many_today", "You have used today's checks. Please come back tomorrow.")
        if response is None:
            try:
                response = await call_next(request)
            except Exception as e:  # Caught here, because the server would print it, and it can hold a client's words.
                log.error("%s unexpected %s", request.state.id, type(e).__name__)
                response = _error(request, 500, "unexpected", "Something went wrong on our side. Your text is safe.", True)
        response.headers["X-Request-ID"] = request.state.id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=()"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; "
            "base-uri 'none'; object-src 'none'; form-action 'self'"
        )
        # Built files have a new name whenever they change, so browsers can keep them. Everything else is checked again.
        keep = request.url.path.startswith("/assets/") and response.status_code in (200, 304)
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable" if keep else "no-cache"
        # Only the ID, address, status and time are logged. Never the text.
        log.info("%s %s %s %s %.0fms", request.state.id, request.method, request.url.path, response.status_code,
                 (time.perf_counter() - started) * 1000)  # fmt: skip
        return response

    app.add_middleware(GZipMiddleware, minimum_size=1000)
    origins = [o.strip().rstrip("/") for o in settings.allowed_origins.split(",") if o.strip()]
    if origins:
        app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                           allow_headers=["content-type"])  # fmt: skip

    @app.exception_handler(BadInput)
    async def bad_input(request: Request, e: BadInput):
        return _error(request, 422, e.code, e.message)

    @app.exception_handler(RequestValidationError)
    async def bad_shape(request: Request, e: RequestValidationError):
        return _error(request, 422, "bad_request", "The website sent something we could not read. Please reload the page.")

    @app.exception_handler(AiUnavailable)
    async def ai_failed(request: Request, e: AiUnavailable):
        return _error(request, 503, e.code, e.message, e.retryable, getattr(request.state, "vague", None))

    @app.get("/health")
    async def health():
        return {"status": "ok", "ai_ready": claude.ready, "version": settings.commit[:7] or "local"}

    @app.post("/conversation")
    async def people(body: ConversationRequest) -> ConversationResponse:
        """Who takes part in a pasted chat. Uses no AI."""
        talk = conversation.read(body.message[: conversation.MAX_CONVERSATION])
        return ConversationResponse(people=talk.people(body.message) if talk else [])

    @app.post("/analyze")
    async def analyze(body: AnalyzeRequest, request: Request) -> AnalyzeResponse:
        message = _project(body.message, body.me)
        # Our own word list works without the AI, so an error can still show these.
        request.state.vague = find_vague(message)
        return await service.analyze(claude, message, body.me)

    @app.post("/builder-test")
    async def builder_test(body: BuilderRequest) -> BuilderResponse:
        return await service.builder_test(claude, service.clients_words(_project(body.message, body.me), body.me), body.points)

    @app.post("/reply")
    async def reply(body: ReplyRequest) -> ReplyResponse:
        message = service.clients_words(_project(body.message, body.me), body.me)
        answer = _text(body.reply, "your client's reply")
        return await service.read_reply(claude, message, body.points, body.questions, answer)

    @app.post("/scope")
    async def scope(body: ScopeRequest) -> ScopeResponse:
        return await service.check_scope(claude, body.points, _text(body.later, "your client's later message"))

    if Path(settings.frontend_dist).is_dir():
        app.mount("/", StaticFiles(directory=settings.frontend_dist, html=True), name="website")
    return app
