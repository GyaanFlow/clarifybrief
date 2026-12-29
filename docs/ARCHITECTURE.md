# 🧱 Architecture

[← All documents](README.md)

ClarifyBrief is a website and a Python backend. On Render they are two services, so the page opens at once while the free backend wakes up. The Docker image holds both, for your own computer or Railway. There is no database.

```mermaid
flowchart LR
  B["Website in the browser"] -->|message| M["Routes and limits"]
  M --> S[Service]
  S -->|contacts hidden| A[Model ladder]
  A <--> C[Claude API]
  S --> R[Rules: Confirmed, Unclear or Missing]
  R --> B
  B <--> L[(Draft in the browser)]

  style B fill:#ffeccb,stroke:#854600,stroke-width:2px,color:#141b34
  style L fill:#ffeccb,stroke:#854600,color:#141b34
  style M fill:#ffffff,stroke:#4c5571,color:#141b34
  style S fill:#ffffff,stroke:#4c5571,color:#141b34
  style A fill:#ffffff,stroke:#4c5571,color:#141b34
  style C fill:#141b34,stroke:#ffe14a,stroke-width:2px,color:#ffffff
  style R fill:#dff4e6,stroke:#14663a,stroke-width:3px,color:#14663a
```

## 🧩 Parts

| Part | Job |
| --- | --- |
| `frontend/src/App.tsx` | Holds the draft and moves between the five steps |
| `frontend/src/Paste.tsx`, `Review.tsx`, `Brief.tsx`, `Questions.tsx`, `Reply.tsx` | One screen each |
| `frontend/src/ScopeGuard.tsx` | The second half of the Reply step: later requests and the change request |
| `frontend/src/Loading.tsx`, `Crash.tsx` | What shows while the AI works, and after an unexpected error |
| `frontend/src/Pages.tsx`, `team.ts` | The menu, and the How it works, Team and Privacy pages at `#/how`, `#/team` and `#/privacy` |
| `frontend/src/Answer.tsx`, `link.ts` | The page that the client opens, and its link |
| `frontend/src/download.tsx` | The printed brief and the Word file |
| `frontend/src/example.ts`, `example.json` | The saved example, recorded by `scripts/record_example.py` |
| `frontend/src/projects.ts`, `Drafts.tsx` | Saves several drafts in the browser, one entry for each client, and changes between them |
| `frontend/src/draft.ts` | Saves the draft in the browser, applies accepted changes, and works out which of the eight essentials are still open |
| `backend/clarify/main.py` | Routes, limits, security headers and error messages |
| `backend/clarify/service.py` | The four jobs: analyse, Builder Test, read a reply and Scope Guard |
| `backend/clarify/hindi.py` | Hindi and Hinglish words, numbers, dates and money, in both scripts |
| `backend/clarify/conversation.py` | Finds who wrote what in a chat or an email thread, without AI |
| `backend/clarify/rules.py`, `words.py`, `text.py` | Find the quote, compare numbers and dates, spot vague words, decide the label, list what is missing |
| `backend/clarify/ai.py`, `prompts.py` | All calls to Claude |
| `backend/clarify/quality.py` | Counts provable problems in an AI answer |
| `backend/clarify/builder.py`, `questions.py` | Compare the three plans, and write and rank the questions |

## 🔄 How one message is analysed

```mermaid
sequenceDiagram
    participant W as Website
    participant S as Server
    participant C as Claude
    participant R as Rules (code)
    W->>S: The client's message
    S->>S: Check the limits, hide contacts
    S->>C: Find the points and their quotes
    C-->>S: Points, without labels
    S->>R: Check quotes, numbers, dates and doubts
    R-->>S: Confirmed or Unclear
    S->>C: Does each Confirmed quote prove its point?
    C-->>S: Can only lower a label
    S->>R: What is missing?
    R-->>S: Missing points
    S-->>W: Labels, quotes and questions
```

1. The server checks the size and the visitor's limit.
2. Email addresses and phone numbers are replaced with characters of the same length, so quote positions stay correct.
3. Claude returns points, each with a category, a statement and a quote. **It has no field for a label.**
4. The rules check every quote, number and date, and decide the label. An invented quote is rejected and counted.
5. A second Claude call checks whether each quote really means the point. It can lower a label, but never raise one.
6. The rules add what is missing from a fixed list, whatever the AI says.
7. Client words that no point covers are listed as "Not used yet", so that nothing is dropped without a warning.
8. The questions are made from the Unclear and Missing points.

A client's reply follows the same path. Each change must quote the reply, and the user accepts or rejects it.

## 🗨️ Whole conversations

Code, not AI, splits the text into messages, and the visitor chooses which names are on their side. Then everything the client did not write is blanked out, with every position kept, before any quote is looked for. So an offer that the builder made can never be proof. The AI still reads the whole conversation, because "5" means nothing without the question before it.

If one person gives a new budget or date in a later message, the later one counts and the earlier one is shown beside it. If two people disagree, or the order is not known as in most email threads, both are Unclear.

## 🛡️ Scope Guard

1. Claude lists the requests in the later message, each with a quote, and names the brief line it may belong to.
2. The rules check each quote, as for any message.
3. Code compares the values. A new amount, date or a "no" that became a "yes" is always *different*, whatever the AI says.
4. A second AI call must agree before a request counts as *already in the brief*. If it does not, or if it fails, the verdict is *not sure*.

So a mistake shows as possible extra work, not as free work.

## 📱 Answer link

**Copy answer link** packs the shown questions into the part of the address after `#`. Browsers do not send that part to a server, so nothing is stored and the page works while the backend sleeps. `link.ts` checks the size and shape of every link, because anyone can write one, and `Answer.tsx` shows everything as plain text. The client's answers contain only numbers and answers. The draft remembers which questions were sent, so "2. Yes" always means the same question.

## 📼 Saved example

**See a finished example** opens one invented conversation that was recorded from the real AI. It is part of the website, so it makes no network calls and works while the backend sleeps or the AI is at its limit. The date is always shown. The visitor's own draft is kept, and comes back when the example is closed.

> [!WARNING]
> Never edit `example.json` by hand. If the data shapes or rules change, `tests/backend/test_example.py` fails, and the example must be recorded again with a real key: `python scripts/record_example.py`.

## 🪜 Model ladder

The smallest model in `CLAUDE_MODELS` answers first. The next model is asked only when the answer is refused, unusable or has problems that our code can prove, or when the model is busy. It gets a list of those problems to repair. The answer with the fewest problems is kept, and the ladder stops when a larger model does no better. A model that hangs is stopped after 30 seconds, so that the next one still has time. [AI_QUALITY.md](AI_QUALITY.md) has the measurements. In the meaning check, only the disputed points go to a larger model.

## 🧭 Decisions

| Decision | Why | Cost |
| --- | --- | --- |
| Code decides the label, not the AI | A guess can never be shown as confirmed | Some true points are marked Unclear |
| Two services on Render | The page, the saved example and the answer link never wait for a sleeping server | The backend must allow the website's address |
| The visitor says who is who in a conversation | A wrong guess would turn the builder's words into proof | One more click |
| No database or accounts | Client messages are never stored on our server | Drafts stay in one browser |
| Limits are kept in memory | No extra service to run | They reset on restart, and only work with one running copy |
| A fixed list of 28 items for the Builder Test | Plans can be compared by code | Unusual projects have items that the list does not cover |
