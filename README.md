<p align="center">
  <img src="docs/assets/banner.png" alt="ClarifyBrief: know what your client actually said. An example message with a Confirmed deadline, an Unclear style and a Missing budget." width="100%">
</p>

<p align="center">
  <a href="https://github.com/GyaanFlow/clarifybrief/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/GyaanFlow/clarifybrief/tests.yml?branch=main&style=for-the-badge&label=tests&labelColor=1d1b16" alt="Test status of the main branch"></a>
  <img src="https://img.shields.io/badge/python-3.13-ffe066?style=for-the-badge&logo=python&logoColor=white&labelColor=1d1b16" alt="Python 3.13">
  <img src="https://img.shields.io/badge/fastapi-backend-1a6b3c?style=for-the-badge&logo=fastapi&logoColor=white&labelColor=1d1b16" alt="FastAPI backend">
  <img src="https://img.shields.io/badge/react-19-8a4b00?style=for-the-badge&logo=react&logoColor=white&labelColor=1d1b16" alt="React 19">
  <img src="https://img.shields.io/badge/claude-api-a1282c?style=for-the-badge&logo=anthropic&logoColor=white&labelColor=1d1b16" alt="Claude API">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-5b564a?style=for-the-badge&labelColor=1d1b16" alt="MIT license"></a>
</p>

<div align="center">

### [🚀 Open the live app][live]

No sign-in. Select **See a finished example** for a tour that needs no AI.

</div>

<p align="center">
  <a href="#-see-it-work">See it work</a> ·
  <a href="#-how-a-label-is-decided">How it decides</a> ·
  <a href="#-measured-not-promised">Results</a> ·
  <a href="#-quickstart">Quickstart</a> ·
  <a href="#-documentation">Documentation</a>
</p>

---

## 🎯 The problem

> "Build a modern website quickly."

Clients often send requests like this. The freelancer has to guess the rest, and both sides find out late that they expected different things.

**ClarifyBrief** turns the message into a project brief that separates what the client said from what nobody has decided yet. Every point has one of three labels:

| Label | Meaning | What you do |
| :---: | --- | --- |
| 🟢 **Confirmed** | The client's own words prove it | Build it |
| 🟡 **Unclear** | The client mentioned it, but it can be read in different ways | Ask about it |
| 🔴 **Missing** | The client did not mention it | Ask about it |

> [!IMPORTANT]
> **The AI may suggest, but only our code can mark a point Confirmed.** A guess becomes a question, never a fact.

---

## 👀 See it work

<p align="center">
  <img src="docs/assets/screen-review.png" alt="The Review screen: the client's message with highlighted words on the left, and labelled points with quotes on the right" width="100%">
</p>

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/assets/screen-paste.png" alt="The Paste screen with a box for the client's message"><br><strong>1. Paste</strong> one client message.</td>
    <td width="50%" valign="top"><img src="docs/assets/screen-brief.png" alt="The Brief screen with export buttons and a Ready to start check"><br><strong>2. Edit</strong> the brief, then copy it or save it as PDF or Word.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/assets/screen-questions.png" alt="The Questions screen with ranked questions beside the Builder Test"><br><strong>3. Ask</strong> the few questions that matter most.</td>
    <td width="50%" valign="top"><img src="docs/assets/screen-reply.png" alt="The Reply screen comparing each point before and after the client's reply"><br><strong>4. Update</strong> from the reply, one accepted change at a time.</td>
  </tr>
</table>

These are real screens. The conversation is the app's saved example: an invented client, with answers recorded from the real AI. Select **See a finished example** on the first screen of [the live app][live] to open it yourself. [The demo script](docs/DEMO.md) is a five-minute tour.

---

## 💡 What makes it different

| | Feature | How it helps |
| :---: | --- | --- |
| 🧪 | **Builder Test** | Claude plans the smallest, a typical and the fullest project that the client's words allow. Our code compares the plans, and the differences become questions |
| 💬 | **Easy-to-answer questions** | At most five show first, in plain words, with options such as "Not decided yet" |
| 🔁 | **Reply Loop** | Each change must quote the client's reply and pass the same checks. A contradiction is shown, never decided for you |

<details>
<summary><strong>More features</strong></summary>
<br>

- 📱 **Answer link.** The client taps the answers on a phone, without signing in.
- 🔍 **Why it is Confirmed.** Select a point to see which checks it passed.
- 🧩 **Not used yet.** Client words that no point covers are listed, so nothing is dropped silently.
- 🚦 **Ready to start?** Shows which essentials are clear and which are still open.
- 🤝 **Message to confirm.** Asks the client to agree to what you understood.
- 📄 **Export.** Copy the brief, save it as a PDF or download a Word file.
- 📝 **Added by you.** Your own changes are marked, so they are never mistaken for the client's words.

</details>

---

## 🔒 How a label is decided

```mermaid
flowchart TD
    A["Claude suggests a point<br/>with a quote"] --> B(["Is the quote<br/>in the message?"])
    B -->|No| X["Rejected and counted"]
    B -->|Yes| C(["Do numbers, dates and<br/>currency match the quote?"])
    C -->|No| U["🟡 Unclear"]
    C -->|Yes| D(["Is it free of vague words,<br/>doubts and conditions?"])
    D -->|No| U
    D -->|Yes| E(["Does a second<br/>AI check agree?"])
    E -->|No| U
    E -->|Yes| K["🟢 Confirmed"]
    L["Fixed list of subjects<br/>that a brief needs"] --> M["🔴 Missing"]

    style A fill:#1d1b16,stroke:#ffe066,stroke-width:2px,color:#faf7ee
    style L fill:#1d1b16,stroke:#ffe066,stroke-width:2px,color:#faf7ee
    style B fill:#fffefa,stroke:#5b564a,color:#1d1b16
    style C fill:#fffefa,stroke:#5b564a,color:#1d1b16
    style D fill:#fffefa,stroke:#5b564a,color:#1d1b16
    style E fill:#fffefa,stroke:#5b564a,color:#1d1b16
    style X fill:#ddd6c4,stroke:#5b564a,color:#1d1b16
    style K fill:#e2f3e7,stroke:#1a6b3c,stroke-width:2px,color:#1a6b3c
    style U fill:#fff0d1,stroke:#8a4b00,stroke-width:2px,color:#8a4b00
    style M fill:#fde8e6,stroke:#a1282c,stroke-width:2px,color:#a1282c
```

The checks are ordinary code in [`rules.py`](backend/clarify/rules.py). The second AI check can lower a label, but never raise one. If that check is unavailable, the website says so.

<details>
<summary><strong>All seven rules</strong></summary>
<br>

1. The quote must be in the message. Only letter case, spaces, and quote mark and dash styles are ignored.
2. Every number, date and currency in the point must be in the quote.
3. Vague words ("modern", "ASAP") and doubt words ("maybe", "around") make a point Unclear.
4. The rest of the sentence counts too. "5-7 pages", "a blog if there is time" and "our old site had a blog" are Unclear.
5. "No blog" is saved as not included, never as a task.
6. Two different deadlines or budgets are both Unclear.
7. A second AI check can lower a label, but never raise one.

</details>

### Small model first

The smallest Claude model answers first, to save tokens. Our code looks for problems it can prove, such as an invented quote or a changed number. If it finds one, or if the model is busy, the next larger model tries, with a list of any problems to repair. The website shows which models were used.

---

## 📊 Measured, not promised

We tested the real AI on 30 invented client messages, three times each, on 29 December 2026. These results are for the 10 messages that we kept aside and never tuned on:

| Check | Before the upgrade | After |
| --- | :---: | :---: |
| Clear facts are Confirmed | 97.4% | **98.3%** |
| Nothing is wrongly Confirmed | 78.6% | **92.9%** |
| Doubts are shown as Unclear | 80.0% | **86.7%** |
| Missing subjects are right | **100%** | 98.8% |
| Changes from a reply are right | **100%** | 94.4% |
| Cost for each request | $0.0085 | **$0.0032** |
| Slowest request | 16.2 s | **8.0 s** |

The set is small, and two results went down. [AI_QUALITY.md](docs/AI_QUALITY.md) has the method, the full numbers and the known mistakes.

---

## 🧱 Architecture

```mermaid
flowchart LR
    B["Website<br/>React"] -->|message| M["API and limits<br/>FastAPI"]
    M --> S["Service"]
    S -->|"contacts hidden"| A["Model ladder"]
    A <--> C["Claude API"]
    S --> R["Rules<br/>decide the label"]
    R -->|"labelled points"| B
    B <--> L[("Draft stays in<br/>the browser")]

    style B fill:#fff0d1,stroke:#8a4b00,stroke-width:2px,color:#1d1b16
    style L fill:#fff0d1,stroke:#8a4b00,color:#1d1b16
    style M fill:#fffefa,stroke:#5b564a,color:#1d1b16
    style S fill:#fffefa,stroke:#5b564a,color:#1d1b16
    style A fill:#fffefa,stroke:#5b564a,color:#1d1b16
    style C fill:#1d1b16,stroke:#ffe066,stroke-width:2px,color:#faf7ee
    style R fill:#e2f3e7,stroke:#1a6b3c,stroke-width:3px,color:#1a6b3c
```

| Part | Tools |
| --- | --- |
| Website | React, TypeScript, Vite, Tailwind CSS, and docx for the Word file |
| Backend | Python, FastAPI, Pydantic, Uvicorn |
| AI | Claude API and the Anthropic Python library |
| Tests | pytest, Playwright, GitHub Actions |
| Hosting | Docker on Railway, or two services on Render |

<details>
<summary><strong>Folder map</strong></summary>

```text
clarifybrief/
├── backend/clarify/     API, rules, prompts and the model ladder
│   ├── rules.py         Decides every label
│   ├── ai.py            Makes every call to Claude
│   └── main.py          Routes, limits and error messages
├── frontend/src/        One file for each screen
├── tests/
│   ├── backend/         Rules, API and model ladder
│   ├── e2e/             The whole workflow in a browser
│   └── ai/              Invented messages that measure the real AI
├── scripts/             Measure the AI, record the saved example
├── docs/                Guides and images
├── Dockerfile           Website and backend in one image
└── render.yaml          Setup for Render
```

</details>

---

## 🚀 Quickstart

You need Python 3.13, Node.js 22.12 or newer, and a [Claude API key](https://platform.claude.com/keys/api-keys).

**1. Get the code**

```bash
git clone https://github.com/GyaanFlow/clarifybrief.git
cd clarifybrief
```

**2. Add your key.** Copy `.env.example` to `.env`, and put your key after `ANTHROPIC_API_KEY=`.

> [!WARNING]
> Git ignores `.env`. Never put a real key in any other file.

**3. Build and start**

```bash
cd frontend
npm ci
npm run build
cd ../backend
pip install -r requirements.txt
python -m clarify
```

Open **http://127.0.0.1:8000**.

<details>
<summary><strong>Run the tests</strong> (no API key needed)</summary>
<br>

From the main folder:

```bash
pip install -r backend/requirements-dev.txt
python -m pytest tests/backend
cd frontend
npm ci
npm run build
npx playwright install chromium
npm run test:e2e
```

</details>

For live reload and common problems, see [Development](docs/DEVELOPMENT.md). To put it online, see [Deployment](docs/DEPLOYMENT.md).

---

## 📚 Documentation

| Understand it | Use and run it | Work on it |
| --- | --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | [Demo script](docs/DEMO.md) | [Development](docs/DEVELOPMENT.md) |
| [AI quality](docs/AI_QUALITY.md) | [Deployment](docs/DEPLOYMENT.md) | [Contributing](CONTRIBUTING.md) |
| [Privacy](PRIVACY.md) | [API](docs/API.md) | [Changelog](CHANGELOG.md) |
| [Security](SECURITY.md) | | |

---

## 🔐 Privacy and limits

- Messages are not stored or logged on our server. The draft stays in the visitor's browser.
- Email addresses and phone numbers are hidden before the text goes to Claude.
- The server limits message length, requests per visitor and AI calls per day.
- A real quote can still be misread, so the quote always stays beside the point. **Check the draft before sending it.**
- Only English is supported. Other languages show a warning.

## 🤖 AI and third-party disclosure

- Claude (Anthropic) helped research and draft the project proposal, and helped write the code, tests and documentation in this repository.
- The product uses the Claude API.
- The libraries used are listed above and in [`requirements.txt`](backend/requirements.txt) and [`package.json`](frontend/package.json).

---

<p align="center">
  Made for the <strong>CodeOfDuty Hackathon</strong> · <a href="LICENSE">MIT License</a><br>
  <sub>Called BriefReady in its earlier planning documents.</sub>
</p>

<!-- LIVE ADDRESS: when the app moves to another host, change only this line. Every link to the live app uses it. -->
[live]: https://clarifybrief-production.up.railway.app/
