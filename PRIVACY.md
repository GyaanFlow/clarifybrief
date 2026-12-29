# 🔐 Privacy

What happens to a client's message in ClarifyBrief. The server has no database and no accounts. The app shows a shorter version on its Privacy page, in [`Pages.tsx`](frontend/src/Pages.tsx), so change both together.

| Data | Where it goes | How long it stays |
| --- | --- | --- |
| The message and the client's reply | Our server, then the Claude API with email addresses and phone numbers hidden | Our server does not store or log them. Anthropic says it normally deletes API data within 30 days and does not train on it by default |
| The drafts, one for each client | Only the visitor's browser (`localStorage`) | Until the visitor deletes them under **Your drafts** or clears the browser's data. On a shared computer, delete them before leaving |
| The questions in an answer link | Inside the link itself, after the `#`. Browsers do not send that part to a server | As long as someone has the link |
| The client's answers on an answer page | Only the client's own browser (`localStorage`), until the client copies or shares them | Until the client deletes them on that page, or opens an answer link more than 30 days later |
| Request logs | Our server and its host: a random request ID, the route, the status and the time taken. For AI calls, the model and the number of tokens | Set by the host |
| The visitor's network address | Our server's memory, to limit requests | Until the server restarts at the latest |

> [!NOTE]
> The hosting company may keep its own access logs.

## What to keep in mind

- **Names and other details are not hidden.** Only email addresses and phone numbers are found and hidden, and an unusual format can be missed. Do not paste secrets.
- **Anyone with an answer link can read its questions**, including the client's words in them.
- The saved example is an invented conversation. It makes no AI calls.

To report a privacy problem, follow [SECURITY.md](SECURITY.md).
