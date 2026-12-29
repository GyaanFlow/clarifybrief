# ClarifyBrief

Turns vague client requests into clear, evidence-backed project briefs, and asks about what's missing.

An entry for the CodeOfDuty Hackathon. The project was called **BriefReady** in its earlier planning documents.

> **Status:** planning. This repository holds only the project structure. Product code will be added when the official build window opens.

## The problem

Clients often send short requests such as "Build a modern website quickly". The freelancer has to guess the rest, and the two sides find out late that they expected different things.

## What it will do

- Turn one pasted request into a brief that can be edited and copied.
- Label each point **Confirmed**, **Unclear** or **Missing**, with the client's own words beside the first two.
- Flag vague words such as "modern" or "ASAP".
- Build a deliverables checklist from confirmed points only, and mark the rest "To be confirmed".
- Suggest a short, prioritised list of questions for the client.

The main rule is that a guess is never presented as a fact.

## Planned stack

| Part | Choice |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Python, FastAPI, Pydantic |
| AI | Claude API |
| Tests | pytest, Playwright |

## Repository layout

| Folder | Contents |
| --- | --- |
| [`frontend/`](frontend/) | Website |
| [`backend/`](backend/) | API, Claude calls and label rules |
| [`tests/`](tests/) | Automated tests and sample requests |
| [`docs/`](docs/) | Project documentation |

## Setup

There is nothing to run yet. Install and run steps will be added with the first code.

Settings are listed in [`.env.example`](.env.example). Copy it to `.env` and put your own key there. Git ignores `.env`, so never put a real key in any other file.

## AI and third-party disclosure

- Claude (Anthropic) helped research and draft the project proposal, and helped create this repository structure and README.
- The product will use the Claude API.
- AI coding tools, templates and libraries used during the build will be listed here.

## License

[MIT](LICENSE)
