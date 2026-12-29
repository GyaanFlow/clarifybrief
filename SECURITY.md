# 🛡️ Security

## Report a problem

> [!IMPORTANT]
> Do not open a public issue for a security problem. Send [a private report](https://github.com/GyaanFlow/clarifybrief/security/advisories/new) instead.

If that page is not available, open an issue that only asks for a private contact, without details. Please include the steps to see the problem, and never a real client message or a key.

## How the project is protected

| Risk | Protection |
| --- | --- |
| The Claude API key leaks | It stays on the server. It is never sent to the browser or saved in Git |
| Client messages leak | They are not stored or logged on our server, not even when it has an error. Email addresses and phone numbers are hidden before the text goes to Claude |
| A message gives orders to the AI | The client's text is treated as data. Instructions inside it cannot mark a point Confirmed. Characters that nobody can see are removed before the AI reads it |
| Someone uses up the AI credit | Limits on message length, requests per visitor, for 10 minutes and for a day, and AI calls per day |
| A changed answer link | The size and shape of every link are checked, and its content is shown as plain text |
| Another site embeds or attacks the page | Security headers block framing and scripts from other sites |

If the API key leaks, follow [these steps](docs/DEPLOYMENT.md#-if-the-key-leaks). [PRIVACY.md](PRIVACY.md) explains where each piece of data goes.
