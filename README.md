# WorkStack Web

> Web companion to [`BiteFoundry/workstack`](https://github.com/BiteFoundry/workstack) — a personal execution hub that multiplexes your work apps into one focused task list.

- **5 Core Views** — Focus, Board, Inbox, Review, Objectives.
- **Plugin Multiplexer Inbox** — one inbox fed by 9 BiteFoundry apps (Teams, Outlook, Linear, Atlassian, Obsidian, Notion, OneNote, SharePoint, Google Docs). Click any item to read it in-app first, then convert to a task, hand off to the CLI, or open the external URL when you choose.
- **Quick-Add DSL** — `Ship demo !P1 @tomorrow ~45m #meetup ^O-001`.
- **Command Palette** — `⌘K` / `Ctrl+K` to jump anywhere.
- **Live bridge (optional)** — connect to a running `bitefoundry-workstack serve` and pull real tasks.

Runs on a demo workspace stored in your browser's `localStorage`: no account, no database.

## Deploy to Replit in 1 minute

1. On [replit.com](https://replit.com), choose **Create App → Import from GitHub** and pick `BiteFoundry/workstack-web`.
2. Nothing to configure: `.replit` already sets Node 22, port `5000` (exposed on 80) and an **Autoscale** deployment (`npm install --include=dev && npm run build`, then `node dist-server/index.mjs`).
3. Click **Run** to preview, then **Deploy → Autoscale → Deploy**. Share the `*.replit.app` URL (a QR code works well for audiences).

`GET /health` returns `{ "ok": true, ... }` once the deployment is live.

## Local development

```sh
npm install
npm run dev                  # API on :5000 + Vite on :5173 (proxies /api and /health)
npm run build && npm start   # production build served by Express on :5000
npm test                     # Node built-in unit tests via tsx
```

`npm run build` bundles both the Vite frontend (`dist/`) and the Express server (`dist-server/index.mjs`), so `npm start` runs cleanly with plain `node` on Windows, macOS, Linux, and Replit Autoscale.

## Quick-Add DSL

| Token | Meaning | Examples |
|---|---|---|
| `!P0`–`!P3` | Priority (default `P2`) | `!P0` |
| `@…` | Due date | `@today` `@tomorrow` `@fri` `@3d` `@2026-12-20` |
| `~…` | Estimate | `~45m` `~1.5h` |
| `#…` | Tags (lowercased, deduped) | `#meetup #web` |
| `^O-…` | Link to an objective | `^O-001` |

Anything that isn't a valid token stays in the title.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `1`–`5` | Switch view: Focus, Board, Inbox, Review, Objectives |
| `a` | Quick-add a task |
| `⌘K` / `Ctrl+K` | Open the command palette |
| `Esc` | Close the palette or dialog |

## Server API

| Route | Purpose |
|---|---|
| `GET /health` | Liveness: service, version, mode |
| `GET /api/v1/info` | App name, views, plugin count |
| `POST /api/bridge/probe` | `{ baseUrl, token? }` → fetches `/health`, `/api/v1/tasks`, `/api/v1/inbox`, and `/api/v1/plugins` from a WorkStack API (loopback or `WORKSTACK_API_URL` origin, 5 s timeout) |

The probe runs on the server. On a Replit deployment it can only reach a WorkStack API that is publicly reachable; to bridge a `bitefoundry-workstack serve` on `127.0.0.1`, run WorkStack Web locally.
