# Security

Please report a security problem privately, through [a private report](https://github.com/GyaanFlow/clarifybrief/security/advisories/new). Do not open a public issue. If that page is not available, open an issue that only asks for a private contact, without details.

- The Claude API key stays on the server. It is never sent to the browser or saved in Git.
- Client messages are not stored or logged on our server. They are sent to the Claude API, with email addresses and phone numbers hidden.
- The client's text is treated as data. Instructions inside it cannot mark a point Confirmed.
