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

## 🐞 Known mistakes

- "Perhaps Android later" was sometimes read as background. It then appears under "Not used yet", not as Unclear.
- A budget such as "Not more than £650" was sometimes put under another subject, so budget was reported as missing.
- A brochure's date for sending the text was sometimes read as a second deadline.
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
