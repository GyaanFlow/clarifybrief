# ⚙️ Backend

The API, built with Python, FastAPI and Pydantic. It is the only part that uses the Claude API key.

| File in `clarify/` | Job |
| --- | --- |
| `main.py` | Routes, limits, security headers and error messages |
| `service.py` | The three jobs: analyse, Builder Test and read a reply |
| `rules.py`, `words.py`, `text.py` | Check the quotes and decide every label |
| `ai.py`, `prompts.py` | All calls to Claude |
| `quality.py` | Counts the problems in an AI answer that code can prove |
| `builder.py`, `questions.py` | Compare the three plans, and write and rank the questions |
| `models.py`, `settings.py` | Data shapes and settings |

Start it from this folder, after `pip install -r requirements.txt`:

```bash
python -m clarify
```

[Architecture](../docs/ARCHITECTURE.md) · [API](../docs/API.md) · [Development](../docs/DEVELOPMENT.md)
