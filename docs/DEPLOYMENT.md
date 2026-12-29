# 🚀 Deployment

[← All documents](README.md)

Choose **one** host. Always deploy `main`. The app now runs on Railway: [open the live app](../README.md#-open-the-live-app).

| | [Railway](#-railway) | [Render](#-render) |
| --- | --- | --- |
| Services | One, for the website and the backend | Two: the website and the backend |
| You enter | Only the API key | The API key, and the website's address if Render changes it |
| When nobody visits | Stays awake, if Serverless is off | The page opens at once. The free backend sleeps after 15 minutes |

## ✅ Before you start

1. Create a separate API key for the live website in the [Claude Console](https://platform.claude.com/settings/keys).
2. Set a monthly spending limit there, because anyone with the link uses your credit.

> [!CAUTION]
> Never put the key in the repo, an issue or a chat. Enter it only on the host's settings page.

## 🟣 Render

[`render.yaml`](../render.yaml) creates two services: `clarifybrief` is the website, and `clarifybrief-api` is the backend. Share the link of the **website**.

1. In the [Render dashboard](https://dashboard.render.com), choose **New**, then **Blueprint**, and connect this repository.
2. Choose the `main` branch and enter `ANTHROPIC_API_KEY` when asked.
3. Deploy, and open the website's address.
4. If it is not `https://clarifybrief.onrender.com`, put the real address in `ALLOWED_ORIGINS` of `clarifybrief-api` and save. Otherwise the website says that it cannot reach the server.
5. Do the checks below.

The website never sleeps. The free backend sleeps after 15 minutes without visits, so the first check after that can take about a minute. The page wakes it as soon as it opens. Before a demo, open the link early or use a paid plan.

## 🚄 Railway

Railway builds the `Dockerfile` by itself. One service serves both the website and the backend, so nothing else needs to be set up. There is no `railway.json`, because Railway is [retiring that file](https://docs.railway.com/infrastructure-as-code).

1. In [Railway](https://railway.com/new), choose **Deploy from GitHub repo** and pick this repository. If the repository is not listed, allow Railway to see it on GitHub.
2. Open the service, then **Variables**, and add `ANTHROPIC_API_KEY`. Nothing else is needed.
3. In **Settings**, check that the branch is `main`, and set the health check path to `/health`.
4. In **Settings**, under **Networking**, generate a domain. If it asks for a port, use the one shown in the deploy log.
5. Deploy, then do the checks below.

Keep one replica, because the limits are kept in memory.

### What it costs

Railway charges for the memory and processor time that are used ([prices](https://docs.railway.com/pricing/plans), December 2026: $10 per GB of memory per month, $20 per processor per month).

| | Measured on one computer | Per month, always on |
| --- | --- | --- |
| Memory | about 100 to 120 MB | about $1.20 |
| Processor, no visitors | about 0.2% | about $0.04 |

So the $5 trial credit is enough for its 30 days, with room for visitors. Claude API use is billed separately by Anthropic.

If the website works but every AI check fails, look at the account: a trial account that Railway has not verified has [restricted outbound network access](https://docs.railway.com/pricing/free-plan). Connect GitHub to verify it.

> [!TIP]
> Leave **Serverless** off while people are judging the website. It saves about $1 a month, but the first visitor after a quiet period can see an [error page](https://docs.railway.com/deployments/serverless).

## 🔀 Move from Railway to Render

Both setups stay in the repo, and no data needs to move, because nothing is stored on the server.

1. Deploy on Render with the steps above, and do the checks below on the new address.
2. In `README.md`, change the address in the last line, which starts with `[live]:`. Every link in this repository leads there, so no other file needs it.
3. If you set a website under **About** on the GitHub page, change it too.
4. Replace the link everywhere else you shared it. Answer links that were already sent still point to the old address, and drafts stay in the browser under the old address.
5. When the new address works for everyone, delete the Railway service.

## 🔎 Check it after every deployment

- [ ] `/health` at the backend's address shows `"status": "ok"`, `"ai_ready": true` and the newest commit of `main` as `version`.
- [ ] The five steps work on a phone and a computer, from an example message to an accepted reply.
- [ ] Two people on different networks do not share one request limit. If they do, `CLIENT_IP_HEADER` is wrong.
- [ ] **See a finished example** works, and an answer link opens on a phone.
- [ ] The host's logs show no client text.

## ⏪ Undo a bad deployment

Redeploy the last good version from the host's deployment list. Then revert the pull request, so `main` is correct too.

## 🔑 If the key leaks

Disable it in the Claude Console, create a new one, and replace it on the host.
