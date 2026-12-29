# 📝 Changelog

Changes that users or developers would notice, newest first. The layout follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

### ✨ Added
- The app knows the kind of work: it asks an app for its screens, and does not ask which pages or hosting a poster, a video or a translation needs.
- 23 more invented test messages, with orders to the AI hidden in requests, chats, replies and later messages.
- A daily limit for each visitor, so that one person cannot use up the AI credit for everybody.
- Checking a message again keeps your changed brief as a separate draft.
- The client's answers survive a reload of the answer page, and can be deleted there.
- Choose which copied list of questions a reply answers, so that "3. Yes" goes to the right one.
- Cancel for every AI check, and a limit of two minutes for a stalled connection.
- Undo after accepting or rejecting a change. Changes from a second reply join the ones that still wait.
- The Back button goes to the last step. Half-typed lines and questions are kept when you open another step.
- Two tabs no longer overwrite each other's draft, and a note appears when the browser cannot save.
- A pasted message that a sample replaced can be brought back. The Word file carries the name of the draft.
- Paste, review, edit, questions and reply screens for computers and phones.
- Evidence rules that decide Confirmed, Unclear and Missing.
- Model ladder that asks the smallest Claude model first.
- Builder Test and Reply Loop.
- One Docker image for the website and API, for your own computer or Railway.
- Render setup with the website and the backend as two services, so that the page opens at once.
- The running commit in `/health`, so a deployment can be checked.
- Documentation for the architecture, API, development and deployment.
- Answer link: the client taps the answers on a phone, without signing in, and sends them back as text.
- "Not used yet" list: client words that no point covers, which you can add, ask about or ignore.
- Save the brief as a PDF, or download it as a Word file.
- "Ready to start?": which essentials are clear, and which are still open.
- A list of what the client's replies changed, with the old and the new wording.
- A message that asks the client to confirm what you understood.
- Saved example: a finished review, recorded from the real AI, that opens even when the AI is not available.
- "Why it is Confirmed": select a confirmed point to see which checks it passed.
- A sample message that tries to trick the AI.
- Undo after removing a point or a question.
- Change the wording and the answer choices of a question, or add your own.
- Your drafts: save a draft for each client, start another one while you wait for a reply, and change between them. Everything stays in the browser.
- Scope Guard: compare a later message with the agreed brief, see which requests are extra work, and copy a change request.
- Whole conversations: paste a WhatsApp chat, a chat with names or an email thread. Only the client's words can be proof, and each point shows who said it and when.
- Hindi and Hinglish, in both scripts, with a sample message.
- An automatic accessibility check of every step and menu page in the browser tests.
- 30 invented test requests and a script that measures the real AI on them, with the results in `docs/AI_QUALITY.md`.
- "Read as background": old values, news and orders to the AI no longer become points, but stay visible under "Not used yet".
- New README with real screenshots for computers and phones, diagrams and results, and a privacy page.
- Filter the points by Confirmed, Unclear or Missing, with a bar that shows how much is settled.
- Loading screens that show the client's message being read and the shape of the coming answer, and small animations for new reviews, finished work and buttons. All of it is off for people who ask for less motion.
- A menu with How it works, Team, Privacy, the documentation, the source code and a way to report a problem. The draft stays as it is while you read.
- The Team page shows what each member is responsible for, and How it works links to every guide.
- Pages for wrong addresses, and a way out when something breaks or a saved draft is damaged.
- A title for every page, text for link previews, and an icon for the home screen of a phone.

### 🔧 Changed
- A budget or date with two ends, such as "20,000 to 25,000", is Unclear, because one end still has to be agreed.
- A question about our price no longer counts as the client's budget.
- New look for every screen: ink and highlighter colours, the client's words in their own typeface, and a wavy line under unclear words. See `docs/DESIGN.md`.
- On phones, the steps are at the bottom of the screen. On computers, the message, the exports and the reply stay in view while you scroll.
- The first content appears in about half the time on a slow phone.
- Questions that only the fullest plan raises are now behind "Optional extras", and the Builder Test first compares only what to ask first. Nothing is dropped.
- Railway needs only the API key. The visitor's address is found by itself there.
- The backend sends the website compressed, and browsers keep the built files, so a second visit loads faster.
- The second AI check reads the whole message, so it notices when the client changes or doubts something elsewhere.
- A larger model gets the list of problems to repair, and the ladder stops when it does no better.
- A model that hangs no longer uses up the time of the next one.

### 🐛 Fixed
- Amounts, dates and sizes such as "100000-150000 rupees" are no longer hidden as phone numbers. A point with hidden words is never Confirmed.
- Dates that do not exist or are in the past are Unclear, with the reason.
- "Tell me the price by Friday" is no longer a deadline or a budget, and "about 6 hours" no longer makes the rest of the sentence unclear.
- An error on the server can no longer print a client's words in the host's log.
- "You will buy the domain" no longer counts as an answer to where the site is hosted.
- **Copy brief** now has the client's words beside each confirmed point, like the PDF and the Word file.
- After you accept or reject a change, the keyboard continues at the next one.
- When a check fails on a phone, the reason is in view.
- "People should book classes" is always a deliverable, even when the AI files it under who the visitors are.
- "Maybe pay online" gets a yes or no question that a client can tap, not a request to describe it.
- A doubt word such as "around" no longer appears as a point of its own beside the amount.
- The message to confirm names each open point, such as "Features: Online payment", not only its subject.
- The PDF and Word file no longer say "Budget: Budget: 50k", and an answer that settles a point is no longer shown as a change to the same words.
- A value that the client replaced ("the budget was $4,000, now $5,500") no longer looks like a contradiction.
- A quote that ends with a full stop is no longer judged by the sentence after it.
- "We have no photos, so please find some" is no longer read as something the client does not want.
- A client can no longer close the tag around their message to write outside it.
- A point is no longer Confirmed when the rest of the sentence changes it: ranges and choices ("5-7 pages", "20 March or 5 April"), conditions ("if there is time"), "later", "instead of", what the old site had, and lists of things the client does not want.
- Reply Loop: two answers about one subject are both kept, and a bare "Yes" can settle only the point that its question was about. The question is shown beside the "Yes".
- Two different finish dates are found even when one is written as "launch by".
- "25 products" no longer counts as an answer to which pages are needed.
- The Builder Test no longer asks again about something that already has a question.
- Reply Loop: a later reply uses the question numbers that the client received. Our own repeated questions and list numbers no longer count as the client's facts.
- Builder Test results are shown as cards on phones, where the table was cut off.
- Highlighted words now wrap like normal text.
- Wrapped results in the plan comparison table now stay in line.
