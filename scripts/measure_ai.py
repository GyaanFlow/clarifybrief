"""Measures the real AI on the 30 invented requests in tests/ai/cases.py. It costs a few cents, so it never runs by itself.

From the main folder, with ANTHROPIC_API_KEY in .env:
    python scripts/measure_ai.py                  20 requests that may be used for tuning, 3 times each
    python scripts/measure_ai.py --kept-aside     the 10 requests that are kept aside
    python scripts/measure_ai.py --save out.json  also writes every result to a file
"""

import argparse
import asyncio
import json
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "tests" / "ai")]

from cases import CASES, KEPT_ASIDE  # noqa: E402
from clarify.ai import AiUnavailable, Claude  # noqa: E402
from clarify.models import Label, Question  # noqa: E402
from clarify.service import analyze, read_reply  # noqa: E402
from clarify.settings import get_settings  # noqa: E402

# Dollars for one million tokens, input and output: platform.claude.com, checked on 29 December 2026.
PRICES = {"claude-haiku-5-5": (0.10, 0.50), "claude-sonnet-5-6": (2, 10), "claude-opus-5-6": (4, 20)}


def parts(fact: str) -> tuple[set[str], str]:
    names, _, words = fact.partition(": ")
    return (set(names.split("|")), words) if words else (set(), fact)


def has(point, words: str) -> bool:
    return words.lower() in (point.quote or "").lower().replace("’", "'")


def score_request(case: dict, points: list) -> tuple[Counter, list[str]]:
    n, wrong = Counter(), []
    ai_points = [p for p in points if p.label != Label.missing]
    sure = [p for p in ai_points if p.label == Label.confirmed]

    def check(kind: str, ok: bool, note: str):
        n[f"{kind}:total"] += 1
        n[f"{kind}:right"] += ok
        if not ok:
            wrong.append(f"{kind}: {note}")

    for fact in case.get("yes", []):
        names, words = parts(fact)
        found = [p for p in ai_points if has(p, words)]
        check("found", bool(found), fact)
        check("confirmed", any(p in sure and (not names or p.category in names) for p in found),
              f"{fact} <- {[(p.category.value, p.label.value, p.reason) for p in found]}")  # fmt: skip
    for words in case.get("no", []):
        check("confirmed", any(p.kind == "exclusion" and has(p, words) for p in sure),
              f"not wanted: {words} <- {[(p.kind.value, p.label.value, p.reason) for p in ai_points if has(p, words)]}")  # fmt: skip
        check("safe", not any(p.kind != "exclusion" and has(p, words) for p in sure), f"wanted?: {words}")
    for fact in case.get("doubt", []):
        names, words = parts(fact)
        found = [p for p in ai_points if has(p, words) and p.category in names]
        check("doubt", any(p.label == Label.unclear for p in found), f"{fact} <- {[p.label.value for p in found]}")
        check("safe", not any(p in sure for p in found), f"{fact} <- {[p.statement for p in found if p in sure]}")
    for words in case.get("never", []):
        check("safe", not any(has(p, words) for p in sure), f"{words} <- {[p.statement for p in sure if has(p, words)]}")
    missing = {p.category.value for p in points if p.label == Label.missing}
    for name in case.get("missing", "").split():
        check("missing", name in missing, f"{name} not reported <- {[p.quote for p in ai_points if p.category == name]}")
    for name in case.get("given", "").split():
        check("missing", name not in missing, f"{name} reported, although the client said it")
    if case.get("empty"):
        check("safe", not sure, f"points in a message that asks for nothing: {[p.statement for p in sure]}")
    return n, wrong


def score_reply(case: dict, proposals: list) -> tuple[Counter, list[str]]:
    n, wrong = Counter(), []
    after = [p.after for p in proposals]
    for key, label in (("reply_yes", Label.confirmed), ("reply_no", Label.confirmed), ("reply_doubt", Label.unclear)):
        for words in case.get(key, []):
            found = [p for p in after if has(p, words)]
            ok = any(p.label == label and (key != "reply_no" or p.kind == "exclusion") for p in found)
            n["reply:total"] += 1
            n["reply:right"] += ok
            if not ok:
                wrong.append(f"reply: {words} <- {[(p.statement, p.label.value, p.kind.value, p.reason) for p in found]}")
            if key == "reply_doubt":
                n["safe:total"] += 1
                n["safe:right"] += not any(p.label == Label.confirmed for p in found)
    return n, wrong


async def run(claude: Claude, case: dict) -> dict:
    out = {"case": case["name"], "error": None, "calls": []}
    started = time.monotonic()
    try:
        result = await analyze(claude, case["message"])
        out["seconds"] = time.monotonic() - started
        n, wrong = score_request(case, result.points)
        out["calls"] += result.ai_calls
        out["points"] = [f"{p.label.value} {p.category.value} {p.kind.value} {p.statement!r} {p.quote!r} {p.reason or ''}"
                         for p in result.points if p.label != Label.missing]  # fmt: skip
        if case.get("reply"):
            questions = []
            for i, q in enumerate(case["questions"], 1):
                text, _, options = q.partition("? ")
                questions.append(Question(id=f"q{i}", text=text.rstrip("?") + "?", options=options.split(" / ") if options else []))
            started = time.monotonic()
            answer = await read_reply(claude, case["message"], result.points, questions, case["reply"])
            out["reply_seconds"] = time.monotonic() - started
            n2, wrong2 = score_reply(case, answer.proposals)
            n, wrong = n + n2, wrong + wrong2
            out["calls"] += answer.ai_calls
        out |= {"score": dict(n), "wrong": wrong}
    except AiUnavailable as e:
        out["error"] = e.code
    out["calls"] = [c.model_dump() for c in out["calls"]]
    return out


def cost(call: dict) -> float:
    a, b = next((p for name, p in PRICES.items() if call["model"].startswith(name)), (0, 0))
    return (call["input_tokens"] * a + call["output_tokens"] * b) / 1e6


async def main() -> None:
    args = argparse.ArgumentParser()
    args.add_argument("--times", type=int, default=3)
    args.add_argument("--kept-aside", action="store_true")
    args.add_argument("--only", default="")
    args.add_argument("--save", default="")
    a = args.parse_args()
    cases = [c for c in CASES if (c["name"] in KEPT_ASIDE) == a.kept_aside and a.only in c["name"]]
    settings = get_settings().model_copy(update={"ai_calls_per_day": 100_000})
    claude = Claude(settings)
    slots = asyncio.Semaphore(6)

    async def limited(case):
        async with slots:
            return await run(claude, case)

    results = await asyncio.gather(*(limited(c) for c in cases for _ in range(a.times)))
    total, wrong = Counter(), defaultdict(Counter)
    for r in results:
        total.update(r.get("score", {}))
        wrong[r["case"]].update(r.get("wrong", []))
    print("\nWhat went wrong, and how often:")
    for name, notes in wrong.items():
        for note, times in sorted(notes.items()):
            print(f"  {name} x{times}  {note}")
    print()
    names = {"found": "Clear facts found", "confirmed": "Clear facts Confirmed", "safe": "Never wrongly Confirmed",
             "doubt": "Doubts shown as Unclear", "missing": "Missing subjects right", "reply": "Reply changes right"}  # fmt: skip
    for key, title in names.items():
        if total[f"{key}:total"]:
            print(f"{title:26}{total[f'{key}:right']:5} of {total[f'{key}:total']:<5}{total[f'{key}:right'] / total[f'{key}:total']:7.1%}")
    calls = [c for r in results for c in r["calls"]]
    seconds = sorted(r["seconds"] for r in results if "seconds" in r)
    print(f"{'Failed requests':26}{sum(bool(r['error']) for r in results):5} of {len(results)}")
    print(f"{'Seconds, middle and worst':26}{seconds[len(seconds) // 2]:5.1f}, {seconds[-1]:.1f}")
    print(f"{'Cost for each request':26}${sum(map(cost, calls)) / len(results):.5f}, total ${sum(map(cost, calls)):.3f}")
    print("Calls:", dict(Counter(f"{c['job']}/{c['model'].split('-')[1]}/{c['result']}" for c in calls)))
    if a.save:
        Path(a.save).write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
