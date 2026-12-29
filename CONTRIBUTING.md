# 🤝 Contributing

Thank you for helping. Setup and test commands are in [Development](docs/DEVELOPMENT.md).

## 🌿 Branches

```mermaid
flowchart LR
    F["frontend"] --> D["dev<br/>joined and tested"]
    B["backend"] --> D
    O["docs"] --> D
    X["feature/..."] --> D
    D -->|release| M["main<br/>the live version"]

    style D fill:#ffeccb,stroke:#854600,stroke-width:2px,color:#141b34
    style M fill:#dff4e6,stroke:#14663a,stroke-width:3px,color:#14663a
```

| Branch | Use |
| --- | --- |
| `main` | The live version. Always ready to deploy. Changes come only from `dev` |
| `dev` | Finished work is joined and tested here |
| `frontend` | Website work |
| `backend` | Server and AI work |
| `docs` | Documentation and project setup |
| `feature/...` | One larger change that needs its own branch |

## 🔁 One change, from start to finish

1. **Choose** or open an issue that says when the work is done.
2. **Update** your branch: `git switch backend`, then `git pull` and `git merge origin/dev`.
3. **Change** one small thing, with a test. Add a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased" if users would notice it.
4. **Open** a pull request into `dev`. Write `Closes #12` in it, with your issue's number.
5. **Merge** when every check passes. Use a **merge commit**, not a squash, because these branches are reused.
6. **Release** with a pull request from `dev` into `main`.

GitHub closes an issue when the change reaches `main`.

## ✍️ Commits

Say what the change does: "Show the running commit in the health check". Keep one topic in each commit, and commit your own work under your own name.

## 📏 Rules

> [!CAUTION]
> Never commit `.env`, a key or a real client message. Use invented examples.

- Only code in [`rules.py`](backend/clarify/rules.py) may mark a point Confirmed.
- Never log client text.
- After changing a prompt, a rule or a model, [measure the AI again](docs/AI_QUALITY.md#-the-test).
