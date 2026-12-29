# ClarifyBrief

[![Tests](https://github.com/GyaanFlow/clarifybrief/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/GyaanFlow/clarifybrief/actions/workflows/tests.yml)

Turns vague client requests into clear, evidence-backed project briefs, and asks about what's missing.

An entry for the CodeOfDuty Hackathon. The project was called **BriefReady** in its earlier planning documents.

## The problem

Clients often send short requests such as "Build a modern website quickly". The freelancer has to guess the rest, and the two sides find out late that they expected different things.

## What it does

1. **Paste** one client message.
2. **Review** each point beside the original message. It is labelled **Confirmed**, **Unclear** or **Missing**, and selecting it highlights the client's words.
3. **Edit** the brief and the deliverables checklist. Your changes are marked "Added by you".
4. **Ask** a short, ranked list of questions that is ready to copy.
5. **Update** the brief from the client's reply, one accepted change at a time.

The main rule: **the AI may suggest, but only our code can mark a point Confirmed.** A guess becomes a question, never a fact.

### Our three improvements

- **Builder Test.** Claude plans the smallest, a typical and the fullest project that the client's words allow. Our code compares the plans, and the differences become questions.
- **Easy-to-answer questions.** At most five show first, in plain words, with options such as "Not decided yet".
- **Reply Loop.** Each change from the client's reply must quote that reply and pass the same checks. A contradiction is shown, never decided for you.

Want to look around first? **See a finished example** on the first screen opens a real, dated recording that needs no AI. [docs/DEMO.md](docs/DEMO.md) is a five-minute tour.

## How a label is decided

Code in [`backend/clarify/rules.py`](backend/clarify/rules.py) checks every suggestion:

1. The quote must be in the message. Only letter case, spaces, and quote mark and dash styles are ignored.
2. Every number, date and currency in the point must be in the quote.
3. Vague words ("modern", "ASAP") and doubt words ("maybe", "around") make a point Unclear.
4. The rest of the sentence counts too. "5-7 pages", "a blog if there is time" and "our old site had a blog" are Unclear.
5. "No blog" is saved as not included, never as a task.
6. Two different deadlines or budgets are both Unclear.
7. A second AI check can lower a label, but never raise one.

A fixed list then finds what is Missing, whatever the AI says.

## Small model first

To save tokens, the smallest Claude model answers first. Ordinary code then looks for problems it can prove: invented quotes, changed numbers, facts that were left out, or an unusable answer. Only then does the next larger model try, with a list of the problems to repair. The answer with the fewest problems is kept, and the website shows which models were used. We measure this on 30 invented requests: see [AI_QUALITY.md](docs/AI_QUALITY.md). See [`ai.py`](backend/clarify/ai.py) and [`quality.py`](backend/clarify/quality.py).

## Run it on your computer

You need Python 3.13, Node.js 22.12 or newer, and a [Claude API key](https://platform.claude.com/keys/api-keys).

Copy `.env.example` to `.env` and put your key after `ANTHROPIC_API_KEY=`. Git ignores `.env`, so never put a real key in any other file. Then run:

```
cd frontend
npm ci
npm run build
cd ../backend
pip install -r requirements.txt
python -m clarify
```

Open http://127.0.0.1:8000. To change the website with live reload, keep the backend running and use `npm run dev` in `frontend/`.

## Tests

None of these need an API key.

```
pip install -r backend/requirements-dev.txt
python -m pytest tests/backend
cd frontend
npm run build
npx playwright install chromium
npm run test:e2e
```

## Put it online

On Render, the website and the backend are two services, set up by [`render.yaml`](render.yaml). The [`Dockerfile`](Dockerfile) builds one image with both, for Railway or your own computer. Follow [the deployment guide](docs/DEPLOYMENT.md) for Render or Railway.

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Development](docs/DEVELOPMENT.md) · [Deployment](docs/DEPLOYMENT.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

## Privacy and limits

- Messages are not stored or logged on the server. The draft stays in the visitor's browser.
- Email addresses and phone numbers are hidden before the text goes to Claude.
- The server limits message length, requests per visitor and AI calls per day.
- A real quote can still be misread, so the quote always stays beside the point. Check the draft before sending it.
- Only English is supported. Other languages show a warning.

## Built with

| Part | Tools |
| --- | --- |
| Website | React, TypeScript, Vite, Tailwind CSS, and docx for the Word file |
| Backend | Python, FastAPI, Pydantic, Uvicorn |
| AI | Claude API and the Anthropic Python library |
| Tests | pytest, Playwright, GitHub Actions |

## AI and third-party disclosure

- Claude (Anthropic) helped research and draft the project proposal, and helped write the code, tests and documentation in this repository.
- The product uses the Claude API.
- The libraries used are listed above and in `backend/requirements.txt` and `frontend/package.json`.

## License

[MIT](LICENSE)
