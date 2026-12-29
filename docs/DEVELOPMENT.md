# 🧰 Development

[← All documents](README.md)

You need Git, Python 3.13 and Node.js 22.12 or newer. Docker is optional.

## 📦 First setup (Windows PowerShell)

```powershell
git clone https://github.com/GyaanFlow/clarifybrief.git
cd clarifybrief
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r backend/requirements-dev.txt
Copy-Item .env.example .env
cd frontend
npm ci
```

On macOS or Linux, use `python3.13 -m venv .venv`, `source .venv/bin/activate` and `cp .env.example .env`.

Put your own key after `ANTHROPIC_API_KEY=` in `.env`. Git ignores this file. The tests do not need a key.

> [!TIP]
> If the project is inside OneDrive, pause syncing during installs, or keep the project in another folder.

## ▶️ Run it

Use two terminals, with the virtual environment active in the first:

```powershell
cd backend
python -m clarify
```

```powershell
cd frontend
npm run dev
```

Open the address that Vite prints. It sends API calls to the backend on port 8000. The settings are explained in [`.env.example`](../.env.example).

## 🧪 Test it

From the main folder:

```powershell
python -m pytest tests/backend
```

From `frontend/`:

```powershell
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser tests use a stand-in for Claude, on computer and phone sizes. They test our code, not the quality of real AI answers. Set `PYTHON` to your Python 3.13 if the tests cannot find it, or `PW_CHANNEL=msedge` to use Edge.

## 🔗 Keep these in step

| When you change | Also change |
| --- | --- |
| A member in `frontend/src/team.ts` | The Team table in `README.md` |
| The Privacy page in `frontend/src/Pages.tsx` | `PRIVACY.md` |
| The results in `docs/AI_QUALITY.md` | `README.md`, and the How it works page in `Pages.tsx` |
| How a screen looks | Its picture in `docs/assets` |

## 🩹 Common problems

| Problem | Fix |
| --- | --- |
| The website says that the AI is unavailable | Check the key in `.env`, your API credit, and `ai_ready` at `/health` |
| Port 8000 is in use | Stop the other program, or set `PORT` in the terminal |
| The page at port 8000 is old or missing | Run `npm run build` in `frontend/` and restart the backend |
