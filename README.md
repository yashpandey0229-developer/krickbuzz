# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A mobile-first, real-time cricket match centre featuring an always-live demo match (`demo`), WebSocket fan-out with lossless reconnect replay, over-bucket predictions & live leaderboard, AI-moderated fan chat, grounded Gemini AI commentary & Q&A ("Ask the Match"), AI innings summaries, offline PWA scorecard, voice Q&A, and Web Push wicket alerts.

## Quick Start (Local)

**Prerequisites:** Node.js >= 22 (uses built-in `node:sqlite` — zero native compilation).

```bash
# 1. Install backend and frontend dependencies
npm run install:all

# 2. Configure environment (optional — works out of the box with grounded fallback)
cp .env.example .env

# 3. Run unit + contract tests (including 50 concurrent WS clients & replay test)
npm test

# 4. Run backend + frontend in dev mode
npm run dev:server   # http://localhost:3001 (API + WS + simulator)
npm run dev:client   # http://localhost:5173 (Vite dev server with proxy)
```

### Production Build (Single Deployable Server)
```bash
npm run build
npm start            # Serves API (/api/*), WebSocket (/ws), and built React SPA on PORT
```

## Test Logins (Seeded Automatically)

| Role  | Email                  | Password     | Access |
|-------|------------------------|--------------|--------|
| Admin | `admin@krikbuzz.live`  | `Admin@12345`| Everything + `POST /api/matches/:id/simulate` + Admin UI controls |
| Fan   | `fan@krikbuzz.live`    | `Fan@12345`  | Predictions, chat, Ask the Match, live feed |

Public signup (`POST /api/auth/signup`) **always** assigns `role: "fan"` server-side.

## Required Contract Endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Returns `{ "status": "ok" }` |
| `POST /api/auth/signup` | `{ email, password, name }` → `{ token, user }` |
| `POST /api/auth/login` | `{ email, password }` → `{ token, user }` |
| `GET /api/matches` | Lists matches including always-live `demo` |
| `GET /api/matches/:id/balls?since=<seq>` | Returns `{ balls: [...] }` strictly after `seq` |
| `WS /ws?matchId=<id>&since=<seq>` | Replays missed balls in order, then streams live `{ type: "ball", seq, ... }` |
| `POST /api/matches/:id/predictions` | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `GET /api/matches/:id/leaderboard` | Sorted fan prediction standings |
| `POST /api/matches/:id/chat` | `{ text }` — 5 msgs/10s rate limit (`429`), AI moderation (`422`) |
| `POST /api/matches/:id/ask` | `{ question }` → `{ answer }` (strictly grounded) |
| `POST /api/matches/:id/simulate` | Admin-only next delivery simulation |

## Feature Status

- [x] **M1 Auth & roles:** bcrypt hashing, JWT Bearer auth, server-enforced `fan`/`admin` roles
- [x] **M2 Live feed:** Sequential `seq` per ball, legal-ball overs calculation, accurate CRR/target/RRR
- [x] **M3 Realtime:** Native `ws` hub, verified 50 concurrent clients < 1s, lossless reconnect replay via `since=<seq>`
- [x] **M4 Predictions:** Locked once over starts, 1 per fan/over (`UNIQUE` constraint), 10 exact / 3 adjacent scoring, live leaderboard
- [x] **M5 Fan chat:** Realtime WS broadcast, sliding-window rate limit (5/10s → HTTP 429), AI moderation (HTTP 422)
- [x] **M6 AI:** Non-blocking per-ball AI commentary + strictly grounded "Ask the Match" (Gemini + deterministic fallback)
- [x] **M7 Product quality:** Mobile-first responsive Tailwind UI, loading/empty/error states, ARIA/keyboard basics
- [x] **G2 AI Innings Summary:** Auto-generated summary with 3 highlights when an innings concludes
- [x] **Bonus — Offline PWA Scorecard:** Service worker (`sw.js`) + `manifest.json` + `localStorage` scorecard caching
- [x] **Bonus — Voice "Ask the Match":** Web Speech API mic input in `AskMatch`
- [x] **Bonus — Web Push Wicket Alerts:** VAPID endpoints + service worker push handler

## Environment Variables
See [`.env.example`](.env.example). If `GEMINI_API_KEY` is omitted, the app seamlessly uses deterministic, strictly grounded templates for commentary, Q&A, innings summaries, and abuse moderation so the live demo never breaks.

## Deployment
A ready-to-deploy [`Dockerfile`](Dockerfile) and [`render.yaml`](render.yaml) are included. Deploying as a persistent Node container (Render, Railway, or Fly.io) ensures native WebSockets (`/ws`) and the 2.5s always-live ball simulator stay online continuously.

## AI Usage Log
- **Where AI helped:** Scaffolding the Express/ws/React boilerplate, drafting unit and 50-client contract tests, and writing initial responsive Tailwind components.
- **What I verified & engineered carefully:** Reconnect replay buffering/deduplication (`replaying` queue + `lastSentSeq` in `server/src/wsHub.js`), strict legal-ball overs math (`server/src/cricket.js`), server-side role/prediction-lock enforcement, non-blocking commentary updates, and deterministic grounding guardrails for "Ask the Match".
- **Where I kept deterministic code instead of LLM calls:** All score calculations, overs, run rates, prediction locking/scoring, rate limiting, and fast-path abuse regexes run purely deterministically — never delegated to an LLM.
