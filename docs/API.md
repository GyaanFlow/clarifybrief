# 🔌 API

[← All documents](README.md)

The website uses these routes. Data shapes are in [`backend/clarify/models.py`](../backend/clarify/models.py).

| Route | Sends | Returns |
| --- | --- | --- |
| `GET /health` | Nothing | `status`, `ai_ready` and `version` (the running commit, or `local`) |
| `POST /analyze` | `message` | Points with labels and quotes, vague words and questions |
| `POST /builder-test` | `message`, `points` | Three plans, their differences and new questions |
| `POST /reply` | `message`, `points`, `questions`, `reply` | Suggested changes with before, after and conflict |

`ai_ready` is `false` when the key is missing, or for a short pause after repeated failures.

A message or reply can have 5,000 characters. Each visitor can send 40 requests in 10 minutes, and the whole service can make 600 AI calls a day. Both limits are settings, listed in [`.env.example`](../.env.example).

## 🚨 Errors

Every error has the same shape:

```json
{"error": {"code": "too_long", "message": "…", "request_id": "…", "retryable": false, "vague_words": []}}
```

| Status | Codes | Meaning |
| --- | --- | --- |
| 413 | `too_large` | The request is too big |
| 422 | `empty`, `too_long`, `bad_request` | The text or data needs fixing |
| 429 | `too_many` | The visitor must wait a few minutes |
| 503 | `ai_busy`, `ai_paused`, `ai_unusable`, `ai_refused`, `ai_rejected`, `ai_key`, `ai_not_configured`, `daily_limit` | No usable AI answer. No result is invented |
| 500 | `unexpected` | A fault on our side. Find it in the logs with the `request_id` |
