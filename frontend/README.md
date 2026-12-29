# 🎨 Frontend

The website, built with React, TypeScript, Vite and Tailwind CSS.

| File in `src/` | Job |
| --- | --- |
| `App.tsx` | Holds the draft and moves between the five steps |
| `Paste.tsx`, `Review.tsx`, `Brief.tsx`, `Questions.tsx`, `Reply.tsx` | One screen each |
| `Loading.tsx` | Loading screens, and the small pictures for empty and finished states |
| `Answer.tsx`, `link.ts` | The page that the client opens, and its link |
| `download.tsx` | The printed brief and the Word file |
| `example.ts`, `example.json` | The saved example. Never edit the JSON by hand |
| `draft.ts` | Saves the draft in the browser and applies accepted changes |
| `fonts/` | The two typefaces and their licences |
| `Pages.tsx`, `team.ts` | The menu, and the How it works, Team and Privacy pages |
| `Crash.tsx` | What the visitor sees after an unexpected error |
| `style.css` | Colours and shared styles. Yellow highlight always means the client's exact words |

| Command | Use |
| --- | --- |
| `npm ci` | Install the libraries |
| `npm run dev` | Live reload, with the backend running on port 8000 |
| `npm run build` | Check the types and build the website |
| `npm run test:e2e` | Test the whole workflow in a browser |

[Design](../docs/DESIGN.md) · [Architecture](../docs/ARCHITECTURE.md) · [Development](../docs/DEVELOPMENT.md)
