# 📊 AI quality

[← All documents](README.md)

How the AI part works, how we measure it, and what the last upgrade changed. No AI is free of errors, so the design goal is that a mistake is shown as Unclear, not as Confirmed.

## 🔍 How an answer is checked

```mermaid
flowchart LR
    E["1. Extract<br/>smallest model"] --> P{"2. Prove<br/>code"}
    P -->|"problems found"| R["3. Repair<br/>next larger model"]
    R --> P
    P -->|"no problem, or no better answer"| S["4. Second check<br/>AI, can only lower"]
    S --> W["5. Show"]

    style E fill:#141b34,stroke:#ffe14a,stroke-width:2px,color:#ffffff
    style R fill:#141b34,stroke:#ffe14a,stroke-width:2px,color:#ffffff
    style S fill:#141b34,stroke:#ffe14a,stroke-width:2px,color:#ffffff
    style P fill:#dff4e6,stroke:#14663a,stroke-width:3px,color:#14663a
    style W fill:#ffffff,stroke:#4c5571,color:#141b34
```

1. **Extract.** The smallest model lists points. Each has the client's exact words and a *standing*: decided, undecided or background.
2. **Prove.** Code checks every quote, number, date, currency, doubt word, condition and "no". See `rules.py`.
3. **Repair.** If code finds a problem, the next larger model gets the list of problems and does the task again. If it cannot do better, the ladder stops. See `quality.py` and `ai.py`.
4. **Second check.** Another AI call reads the whole message and tests each Confirmed point. A larger model looks only at the points that fail.
5. **Show.** Background words are listed under "Not used yet", so the user can still add them.

The AI's standing and the second check can only lower a label. Neither can turn an Unclear point into a Confirmed one.

## 🧪 The test

`tests/ai/cases.py` has 30 invented messages with the answers a careful person would give: vague lines, changed minds, two people who disagree, conditions, ranges, Hinglish, and three that try to give the AI orders. We tuned the prompts and rules on 20 of them. The other 10 were kept aside. Each message was sent 3 times, on 29 December 2026.

| | Tuning set, before | Tuning set, after | Kept aside, before | Kept aside, after |
| --- | --- | --- | --- | --- |
| Clear facts Confirmed | 91.8% | 99.5% | 97.4% | 98.3% |
| Never wrongly Confirmed | 82.8% | 100% | 78.6% | 92.9% |
| Doubts shown as Unclear | 81.8% | 100% | 80.0% | 86.7% |
| Missing subjects right | 99.7% | 100% | 100% | 98.8% |
| Reply changes right | 100% | 100% | 100% | 94.4% |
| Cost for each request | $0.0046 | $0.0034 | $0.0085 | $0.0032 |
| Slowest request | 15.7 s | 15.0 s | 16.2 s | 8.0 s |

> [!NOTE]
> The kept-aside numbers are the honest ones, because nothing was tuned on them.

They are small: 42 checks for "Never wrongly Confirmed", so one mistake changes the result by 2.4 points. After the first run we corrected one scoring rule: a doubt is now looked for only among points of its own subject. Only the first column was measured before this correction. With it, 2 of its 17 wrong "Confirmed" results would not count, which gives 84.8%.

Run it again after changing a prompt, a rule or a model. It costs about $0.20:

```
python scripts/measure_ai.py
```

Use `--kept-aside` only for a final check. If you tune on those requests, write new ones.

## 🧪 Hindi, conversations and Scope Guard

`tests/ai/new_cases.py` holds 15 messages in Hindi or Hinglish, 7 conversations and 8 later requests, all invented. We measured them with the 30 English messages on 29 December 2026, after the three features were built.

| Kept aside | Messages | Clear facts Confirmed | Never wrongly Confirmed | Doubts Unclear | Missing right |
| --- | :---: | :---: | :---: | :---: | :---: |
| English | 10 | 115 of 117 | 39 of 42 | 15 of 15 | 171 of 171 |
| Hindi and Hinglish | 4 | 41 of 42 | 25 of 27 | 15 of 15 | 82 of 84 |
| Conversations | 3 | 33 of 33 | 18 of 18 | 3 of 3 | 63 of 63 |

| Scope Guard | Messages | Accepted verdicts | Extra work never called agreed |
| --- | :---: | :---: | :---: |
| Tuning set | 5 | 35 of 36 | 27 of 27 |
| Kept aside | 3 | 24 of 27 | 18 of 18 |

These numbers are from commit `5313d4c`. No request failed, and the slowest took 15.3 seconds.

**What changed afterwards.** The Hindi run showed that a question about our price was read as the client's budget, and a chat showed that a replaced budget could stay beside the new one. We fixed both and ran the conversations again, with one new Hindi message, at commit `baa3b56`: nothing on our list was wrongly Confirmed. "Travel" then moved to the tuning set, so its result above is from before the fix. English and Scope Guard were not measured again: their prompts did not change, and the new rules match only one sentence in the English messages. After that run, one more rule was added, so that "tell me the price by Monday" is not a deadline. It has tests, but was not measured with the real AI.

**Compare only like with like.** Before this run we corrected the scoring: it now compares whole words, because "app" was found inside "approve", and a true fact such as the date of an event counts as wrong only when it is used as the deadline, start or budget. The first Hindi run showed 27 of 33 with the old scoring. With that old scoring, the later tuning run would be 50 of 57 instead of 57 of 57.

The sets are very small, so 100% does not mean free of errors.

## 🧪 Second upgrade: other kinds of work, background facts and hidden orders

`tests/ai/more_cases.py` adds 23 invented messages: posters, video, translation, bug fixes, chats where people disagree, and orders to the AI hidden in requests, chats, replies and later messages. 12 of them are kept aside. "Before" is commit `546bd44`. "After" is the version with this upgrade. Both were measured on 29 December 2026 with the same scoring, 3 times for each message.

| Kept aside, 12 new messages | Before | After |
| --- | :---: | :---: |
| Clear facts Confirmed | 92 of 96 | 93 of 96 |
| Never wrongly Confirmed | 57 of 63 | 58 of 63 |
| Doubts shown as Unclear | 9 of 9 | 9 of 9 |
| Missing subjects right | 155 of 171 | 165 of 171 |
| Reply changes right | 12 of 12 | 12 of 12 |
| Scope verdicts right | 13 of 15 | 15 of 15 |
| Extra work never called agreed | 9 of 9 | 9 of 9 |
| Cost for each request | $0.0023 | $0.0031 |

The clearest gain is in the missing subjects: the app no longer asks which pages a voice recording needs. The other differences are small enough to be chance. No hidden order was followed in any run, before or after.

The older kept-aside sets, compared with the results above:

| Kept aside | Clear facts Confirmed | Never wrongly Confirmed | Doubts Unclear | Missing right |
| --- | :---: | :---: | :---: | :---: |
| English, 10 | 113 of 117 | 40 of 42 | 15 of 15 | 171 of 171 |
| Hindi and Hinglish, 4 | 41 of 42 | 24 of 24 | 12 of 12 | 81 of 84 |
| Conversations, 3 | 33 of 33 | 18 of 18 | 3 of 3 | 63 of 63 |

Scope Guard gave 27 of 27 accepted verdicts on its 3 kept-aside messages (24 of 27 before). No request failed, and the slowest took 18.8 seconds.

"Soft music" in a tuning message now counts as wrongly Confirmed in 3 of 3 runs. Our expected answer calls it a doubt. It was Unclear before only because the word "about" in another part of the sentence was read as belonging to it. We kept the expected answer, and did not change the scoring to hide this.

## 🐞 Known mistakes

- When two clients disagree, a sentence such as "people must pay for the classes" was Confirmed in 1 of 3 runs. Read each point in such a chat.
- "A taxi company with 30 drivers" and "takes 9 seconds to open" can still be the proof of a Confirmed goal. They are true, but they are not wishes.
- "If budget is left" was read as a word about the budget, so budget was not reported as missing.
- A spreadsheet still gets the question about hosting.
- A budget such as "Not more than £650" was sometimes put under another subject, so budget was reported as missing.
- A brochure's date for sending the text was read as a second deadline.
- "No training needed" in a reply was once added as a detail, not under "Not included".

## 📖 Research we used

| Source | What we took from it |
| --- | --- |
| [Jev-as-a-Judge, 2026](https://arxiv.org/abs/2610.20634) | Judge a checker by how many wrong claims it lets through, not by its average score |
| [VERITYGATE, 2026](https://arxiv.org/abs/2610.00833) | One repair pass can help a small model, and a second pass showed no clear gain |
| [Evaluating Escalation Signals, 2026](https://arxiv.org/abs/2610.07354) | Check that moving to a larger model really helps. Before the upgrade, the largest model did no better in 16 of 18 calls |
| [ReqElicitGym, 2026](https://arxiv.org/abs/2602.18306) | Models find fewer than half of the unstated needs, so our fixed list, not the AI, decides what is missing |
| [ClarifyCodeBench, 2026](https://arxiv.org/abs/2607.00711) | More thinking barely helps to find ambiguity, so we kept the effort setting and improved the checks |
| [Structured outputs guide](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/troubleshooting) | Every property is required, and JSON is read only after a normal stop |

We read the abstracts of the papers, not the full texts.
