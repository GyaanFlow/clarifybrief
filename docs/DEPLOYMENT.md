# Deployment

Choose **one** host. Always deploy `main`.

## Before you start

1. Create a separate API key for the live website in the [Claude Console](https://platform.claude.com/settings/keys).
2. Set a monthly spending limit there, because anyone with the link uses your credit.
3. Never put the key in the repo, an issue or a chat. Enter it only on the host's settings page.

## Render

[`render.yaml`](../render.yaml) creates two services: `clarifybrief` is the website, and `clarifybrief-api` is the backend. Share the link of the **website**.

1. In the [Render dashboard](https://dashboard.render.com), choose **New**, then **Blueprint**, and connect this repository.
2. Choose the `main` branch and enter `ANTHROPIC_API_KEY` when asked.
3. Deploy, and open the website's address.
4. If it is not `https://clarifybrief.onrender.com`, put the real address in `ALLOWED_ORIGINS` of `clarifybrief-api` and save. Otherwise the website says that it cannot reach the server.
5. Do the checks below.

The website never sleeps. The free backend sleeps after 15 minutes without visits, so the first check after that can take about a minute. The page wakes it as soon as it opens. Before a demo, open the link early or use a paid plan.

## Railway

Railway finds the `Dockerfile` by itself. We do not include a `railway.json`, because Railway is [retiring that file](https://docs.railway.com/config-as-code).

1. Create a project from this GitHub repository. One service serves both the website and the backend.
2. In the service's variables, add `ANTHROPIC_API_KEY`, and `CLIENT_IP_HEADER` with the value `X-Real-IP`.
3. In its settings, choose the `main` branch and set the health check path to `/health`.
4. Keep one replica, because the limits are kept in memory.
5. Generate a public domain, then do the checks below.

## Check it after every deployment

- [ ] `/health` at the backend's address shows `"status": "ok"`, `"ai_ready": true` and the newest commit of `main` as `version`.
- [ ] The five steps work on a phone and a computer, from an example message to an accepted reply.
- [ ] Two people on different networks do not share one request limit. If they do, `CLIENT_IP_HEADER` is wrong.
- [ ] **See a finished example** works, and an answer link opens on a phone.
- [ ] The host's logs show no client text.

## Undo a bad deployment

Redeploy the last good version from the host's deployment list. Then revert the pull request, so `main` is correct too.

## If the key leaks

Disable it in the Claude Console, create a new one, and replace it on the host.
