# Contributing

## Branches

| Branch | Use |
| --- | --- |
| `main` | The live version. Always ready to deploy. Changes come only from `dev` |
| `dev` | Finished work is joined and tested here |
| `frontend` | Website work |
| `backend` | Server and AI work |
| `docs` | Documentation and project setup |

## One change, from start to finish

1. Choose or open an issue that says when the work is done.
2. Update your branch: `git switch backend`, then `git pull` and `git merge origin/dev`.
3. Make a small change with a test. Add a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased" if users would notice it.
4. Push, and open a pull request into `dev`. Write `Closes #12` in it, with your issue's number.
5. Merge when every check passes. Use a **merge commit**, not a squash, because these branches are reused.
6. To release, open a pull request from `dev` into `main`.

GitHub closes an issue when the change reaches `main`.

## Commits

Say what the change does: "Show the running commit in the health check". Keep one topic in each commit, and commit your own work under your own name.

## Rules

- Never commit `.env`, a key or a real client message. Use invented examples.
- Only code in `rules.py` may mark a point Confirmed.
- Never log client text.
- Setup and test commands are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
