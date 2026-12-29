# Changelog

Changes that users or developers would notice, newest first. The layout follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

### Added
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

### Fixed
- A point is no longer Confirmed when the rest of the sentence changes it: ranges and choices ("5-7 pages", "20 March or 5 April"), conditions ("if there is time"), "later", "instead of", what the old site had, and lists of things the client does not want.
- Reply Loop: two answers about one subject are both kept, and a bare "Yes" can settle only the point that its question was about. The question is shown beside the "Yes".
- Two different finish dates are found even when one is written as "launch by".
- "25 products" no longer counts as an answer to which pages are needed.
- The Builder Test no longer asks again about something that already has a question.
- Reply Loop: a later reply uses the question numbers that the client received. Our own repeated questions and list numbers no longer count as the client's facts.
- Builder Test results are shown as cards on phones, where the table was cut off.
- Highlighted words now wrap like normal text.
- Wrapped results in the plan comparison table now stay in line.
