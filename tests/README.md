# 🧪 Tests

| Folder | What it tests | Real AI? | Command |
| --- | --- | :---: | --- |
| `backend/` | Rules, API, failures and the model ladder | No | `python -m pytest tests/backend` |
| `e2e/` | The whole workflow in a browser, on computer and phone sizes | No | `npm run test:e2e` in `frontend/` |
| `ai/` | 30 invented English messages, 15 in Hindi or Hinglish, 7 conversations, 8 later requests, and 23 about other kinds of work, disagreements and hidden orders. They measure the real AI | Yes, a few cents for each set | `python scripts/measure_ai.py` |

The first two use a stand-in for Claude, need no key, and run on GitHub for every pull request. The results of the third are in [AI quality](../docs/AI_QUALITY.md).

Sample requests are invented and contain no real client data.
