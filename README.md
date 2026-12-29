<p align="center">
  <img src="docs/assets/banner.png" alt="ClarifyBrief: know what your client actually said. An example message with a Confirmed deadline, an Unclear style and a Missing budget." width="100%">
</p>

<p align="center">
  <a href="https://github.com/GyaanFlow/clarifybrief/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/GyaanFlow/clarifybrief/tests.yml?branch=main&style=for-the-badge&label=tests&labelColor=141b34" alt="Test status of the main branch"></a>
  <img src="https://img.shields.io/badge/python-3.13-ffe14a?style=for-the-badge&logo=python&logoColor=white&labelColor=141b34" alt="Python 3.13">
  <img src="https://img.shields.io/badge/fastapi-backend-14663a?style=for-the-badge&logo=fastapi&logoColor=white&labelColor=141b34" alt="FastAPI backend">
  <img src="https://img.shields.io/badge/react-19-854600?style=for-the-badge&logo=react&logoColor=white&labelColor=141b34" alt="React 19">
  <img src="https://img.shields.io/badge/claude-api-a3202c?style=for-the-badge&logo=anthropic&logoColor=white&labelColor=141b34" alt="Claude API">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4c5571?style=for-the-badge&labelColor=141b34" alt="MIT license"></a>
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
  <a href="#-documentation">Documentation</a> ·
  <a href="#-team">Team</a>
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
    <td width="50%" valign="top"><img src="docs/assets/screen-paste.png" alt="The Paste screen with a box for the client's message"><br><strong>1. Paste</strong> one client message, or a whole chat.</td>
    <td width="50%" valign="top"><img src="docs/assets/screen-brief.png" alt="The Brief screen with export buttons and a Ready to start check"><br><strong>2. Edit</strong> the brief, then copy it or save it as PDF or Word.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/assets/screen-questions.png" alt="The Questions screen with ranked questions beside the Builder Test"><br><strong>3. Ask</strong> the few questions that matter most.</td>
    <td width="50%" valign="top"><img src="docs/assets/screen-reply.png" alt="The Reply screen comparing each point before and after the client's reply"><br><strong>4. Update</strong> from the reply, one accepted change at a time. Later, check new requests with Scope Guard.</td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/assets/screen-scope.png" alt="Scope Guard: a new deadline is marked Different, online ordering is New"><br><strong>Scope Guard:</strong> later requests, compared with the agreed brief.</td>
    <td width="50%" valign="top"><img src="docs/assets/screen-drafts.png" alt="The Your drafts page with the open draft and a saved one"><br><strong>Your drafts:</strong> one for each client, saved in the browser.</td>
  </tr>
</table>

**On a phone,** the steps move to the bottom of the screen. The last picture is the page that the client opens from an answer link:

<p align="center">
  <img src="docs/assets/screen-phones.png" alt="Four phone screens: the first screen, a review with highlighted words, the open menu, and the client's page with questions to answer" width="100%">
</p>

**The menu** explains the project inside the app, and never touches the draft:

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/assets/screen-how.png" alt="The How it works page with the five steps"><br><strong>How it works:</strong> the steps, the checks, the results and common questions.</td>
    <td width="50%" valign="top"><img src="docs/assets/screen-team.png" alt="The Team page with the role and area of each of the four members"><br><strong>Team:</strong> who is responsible for what.</td>
  </tr>
</table>

These are real screens with answers from the real AI. The clients are invented. To see a finished review without waiting, select **See a finished example** on the first screen of [the live app][live]. [The demo script](docs/DEMO.md) is a five-minute tour.

---

## 💡 What makes it different

| | Feature | How it helps |
| :---: | --- | --- |
| 🧪 | **Builder Test** | Claude plans the smallest, a typical and the fullest project that the client's words allow. Our code compares the plans, and the differences become questions |
| 💬 | **Easy-to-answer questions** | At most five show first, in plain words, with options such as "Not decided yet" |
| 🔁 | **Reply Loop** | Each change must quote the client's reply and pass the same checks. A contradiction is shown, never decided for you |
| 🛡️ **Scope Guard** | Paste what the client asks for later. Each request is compared with the agreed brief: already in it, different, or new. Then copy a change request with your price |
| 🗨️ **Whole conversations** | Paste a WhatsApp chat or an email thread and choose which person is you. Your own words are never proof, and a later value replaces an earlier one in plain sight |
| 🇮🇳 **Hindi and Hinglish** | "Blog nahi chahiye" and "ब्लॉग नहीं चाहिए" both mean no blog. Numbers, dates, doubts and vague words are checked in both scripts |

<details>
<summary><strong>More features</strong></summary>
<br>

- 🧰 **Fits the work.** An app is asked for its screens. A poster or a video is not asked which pages it needs.
- ↩️ **Undo, Back and Cancel.** Change your mind about an accepted change, or stop a check that takes too long.
- 🗃️ **Your drafts.** One saved draft for each client, so that work on another can go on while you wait for a reply.
- 📱 **Answer link.** The client taps the answers on a phone, without signing in.
- 🔍 **Why it is Confirmed.** Select a point to see which checks it passed.
- 🧩 **Not used yet.** Client words that no point covers are listed, so nothing is dropped silently.
- 🚦 **Ready to start?** Shows which essentials are clear and which are still open.
- 🤝 **Message to confirm.** Asks the client to agree to what you understood.
- 📄 **Export.** Copy the brief, save it as a PDF or download a Word file.
- 🗂️ **Filter by label.** The counts and the bar show how much is settled. Select one to see only those points.
- 📼 **Saved example.** A finished review that opens even when the AI is not available.
- 🖥️ **Made for every screen.** Tested from 320 to 1920 pixels wide, by keyboard, and with less motion for people who ask for it.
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

    style A fill:#141b34,stroke:#ffe14a,stroke-width:2px,color:#ffffff
    style L fill:#141b34,stroke:#ffe14a,stroke-width:2px,color:#ffffff
    style B fill:#ffffff,stroke:#4c5571,color:#141b34
    style C fill:#ffffff,stroke:#4c5571,color:#141b34
    style D fill:#ffffff,stroke:#4c5571,color:#141b34
    style E fill:#ffffff,stroke:#4c5571,color:#141b34
    style X fill:#d3d9e7,stroke:#4c5571,color:#141b34
    style K fill:#dff4e6,stroke:#14663a,stroke-width:2px,color:#14663a
    style U fill:#ffeccb,stroke:#854600,stroke-width:2px,color:#854600
    style M fill:#fde5e4,stroke:#a3202c,stroke-width:2px,color:#a3202c
```

The checks are ordinary code in [`rules.py`](backend/clarify/rules.py). The second AI check can lower a label, but never raise one. If that check is unavailable, the website says so.

<details>
<summary><strong>All seven rules</strong></summary>
<br>

1. The quote must be in the message. Only letter case, spaces, and quote mark and dash styles are ignored.
2. Every number, date and currency in the point must be in the quote.
3. Vague words ("modern", "ASAP") and doubt words ("maybe", "around") make a point Unclear.
4. The rest of the sentence counts too. "5-7 pages", "a blog if there is time" and "our old site had a blog" are Unclear, and so is a budget such as "20,000 to 25,000".
5. "No blog" is saved as not included, never as a task.
6. Two different deadlines or budgets are both Unclear. In a conversation, the same person's later value counts, and the earlier one stays visible.
7. A second AI check can lower a label, but never raise one.

</details>

### Small model first

The smallest Claude model answers first, to save tokens. Our code looks for problems it can prove, such as an invented quote or a changed number. If it finds one, or if the model is busy, the next larger model tries, with a list of any problems to repair. The website shows which models were used.

---

## 📊 Measured, not promised

We tested the real AI on 83 invented client messages, at least three times each, on 29 December 2026. These results are only for messages that we kept aside and had not tuned on:

| Kept aside | Clear facts Confirmed | Never wrongly Confirmed | Doubts shown as Unclear | Missing subjects right |
| --- | :---: | :---: | :---: | :---: |
| English, 10 messages | **96.6%** | **95.2%** | **100%** | **100%** |
| Hindi and Hinglish, 4 messages | **97.6%** | **100%** | **100%** | **96.4%** |
| Conversations, 3 | **100%** | **100%** | **100%** | **100%** |
| Other kinds of work, disagreements and hidden orders, 12 | **96.9%** | **92.1%** | **100%** | **96.5%** |

All 42 Scope Guard verdicts on kept-aside messages were accepted. No hidden order to the AI was followed. A request costs about $0.003.

The sets are small, so 100% does not mean free of errors. [AI_QUALITY.md](docs/AI_QUALITY.md) has the method, the full numbers and the known mistakes.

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

    style B fill:#ffeccb,stroke:#854600,stroke-width:2px,color:#141b34
    style L fill:#ffeccb,stroke:#854600,color:#141b34
    style M fill:#ffffff,stroke:#4c5571,color:#141b34
    style S fill:#ffffff,stroke:#4c5571,color:#141b34
    style A fill:#ffffff,stroke:#4c5571,color:#141b34
    style C fill:#141b34,stroke:#ffe14a,stroke-width:2px,color:#ffffff
    style R fill:#dff4e6,stroke:#14663a,stroke-width:3px,color:#14663a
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
│   ├── hindi.py         Hindi and Hinglish words, numbers and dates
│   ├── conversation.py  Who wrote what in a pasted chat
│   ├── ai.py            Makes every call to Claude
│   └── main.py          Routes, limits and error messages
├── frontend/src/        One file for each screen, and Pages.tsx for the menu pages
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
| [Security](SECURITY.md) | [Design](docs/DESIGN.md) | |

---

## 🔐 Privacy and limits

- Messages are not stored or logged on our server. Drafts stay in the visitor's browser.
- Email addresses and phone numbers are hidden before the text goes to Claude.
- The server limits message length, requests per visitor and AI calls per day.
- A real quote can still be misread, so the quote always stays beside the point. **Check the draft before sending it.**
- English, Hindi and Hinglish are supported, and the brief is written in English. Other languages show a warning.
- Screenshots, voice notes and files can't be read. Paste the text.

## 👥 Team

| Member | Role | Responsible for |
| --- | --- | --- |
| **Akram Saifi** (team leader) | ML and research | The lists of vague words and missing subjects, the ranking of questions, the test requests and measuring the AI |
| **Gaurav Tomar** · [GitHub](https://github.com/GyaanFlow) · [LinkedIn](https://www.linkedin.com/in/gaurav-tomar-630b2a316) | Backend and ML | The FastAPI service, the Claude prompts, the rules that check every quote, and the backend of the Builder Test and Reply Loop |
| **Riyanshi Tomar** | Frontend and documentation | The Paste, Review and Brief screens, the checklist, the copy buttons, the README and the guides |
| **Vineet Kamal** | Design and testing | The design of the screens, accessibility, browser tests and test sessions with users |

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
