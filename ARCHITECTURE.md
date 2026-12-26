# Krikbuzz Live — Architecture & Design Decisions

## System Diagram

```mermaid
flowchart LR
  subgraph Client["React + Vite PWA Client"]
    UI["Scoreboard / Feed / Predictions / Chat / Ask AI"]
    SW["Service Worker (sw.js)\nOffline Cache + Web Push"]
  end

  subgraph Server["Node.js Monolith (Express + ws)"]
    API["REST API (/api/*)"]
    WSHub["WebSocket Hub (/ws?matchId&since)"]
    Sim["Ball Simulator (demo, 2.5s loop)"]
    Cricket["Pure Cricket Engine (cricket.js)"]
    AI["AI Service (Gemini + Grounded Fallback)"]
    Push["Web Push (VAPID)"]
  end

  DB[("SQLite (node:sqlite WAL)")]

  UI -- "HTTP + Bearer JWT" --> API
  UI <-- "WebSocket (seq replay + live)" --> WSHub
  Push -. "Wicket Notification" .-> SW
  API --> DB
  API --> AI
  Sim --> Cricket
  Sim --> DB
  Sim -- "1. Instant Fan-Out" --> WSHub
  Sim -. "2. Async Commentary" .-> AI
  AI -. "Update + Broadcast" .-> WSHub
  Sim -. "On Wicket" .-> Push
```

## Data Model (SQLite, WAL mode)

- **`users`**: `id`, `email` (UNIQUE), `password_hash`, `name`, `role` (`'fan' | 'admin'`), `created_at`
- **`matches`**: `id` (`'demo'`), `title`, `team_a`, `team_b`, `max_overs`, `status`, `venue`
- **`balls`**: `id`, `match_id`, `seq` (UNIQUE per match, strictly increasing integer), `innings`, `over_num`, `ball_num`, `batter`, `bowler`, `runs`, `extra_runs`, `extra_type` (`NULL | 'WD' | 'NB'`), `is_wicket`, `wicket_type`, `commentary`
- **`predictions`**: `id`, `match_id`, `user_id`, `innings`, `over`, `bucket` (`'0-5' | '6-10' | '11+'`), `actual_runs`, `actual_bucket`, `points_awarded`, `scored_at` — `UNIQUE(match_id, user_id, innings, over)` prevents double predictions at the DB layer.
- **`chat_messages`**: `id`, `match_id`, `user_id`, `user_name`, `text`, `created_at`
- **`innings_summaries`**: `id`, `match_id`, `innings` (UNIQUE per match), `summary`, `highlights_json`
- **`push_subscriptions`**: `id`, `user_id`, `endpoint` (UNIQUE), `p256dh`, `auth`

## Key Walkthrough Topics

### 1. How a Reconnecting Fan Gets Every Missed Ball (Zero Gaps, Zero Duplicates)
In `server/src/wsHub.js`:
1. The client tracks `lastSeqRef.current` (highest `seq` received so far) and reconnects to `/ws?matchId=demo&since=<lastSeq>`.
2. On upgrade, the server marks the client `replaying = true` with a temporary `pending` queue.
3. The server queries SQLite: `SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC`.
4. Every missed ball is sent in ascending `seq` order and advances `client.lastSentSeq`.
5. Any live ball broadcast *during* the replay was pushed into `client.pending` instead of bypassing the queue. Once replay finishes, the server drains `pending`, skipping any ball with `seq <= client.lastSentSeq`.
6. Finally, `client.replaying = false` switches the client straight to live fan-out.

### 2. How We Stop the AI from Inventing Stats
- **Single source of truth:** `computeScorecard()` and `buildMatchFacts()` compute all runs, wickets, overs, run rates, top scorers, and bowling figures deterministically from stored `balls` rows.
- **Grounded prompting:** `askTheMatch()` passes only that verified JSON snapshot to Gemini with `temperature: 0` and explicit rules to refuse anything outside the JSON (weather, future outcomes, salaries, history).
- **Non-blocking commentary:** `simulateNextBall()` immediately persists and broadcasts the ball with deterministic template commentary, then invokes Gemini asynchronously and sends a lightweight `{ type: "commentary", seq, commentary }` patch event. LLM latency or failure never delays the live feed.
- **Graceful fallback:** Without `GEMINI_API_KEY`, deterministic Q&A and regex moderation enforce the same contracts cleanly.

### 3. Trade-Offs
- **SQLite (`node:sqlite`) vs. PostgreSQL:** Chosen for zero-config single-container deployment and fast synchronous reads with WAL mode. Trade-off: single-writer node; at horizontal scale we would move to PostgreSQL.
- **In-memory WS room map vs. Redis pub/sub:** Single-instance broadcast is sub-millisecond and handles thousands of concurrent sockets easily. For multi-instance scaling (G1), a Redis pub/sub channel per `matchId` drops directly into `broadcast()`.
- **In-memory chat rate limiter:** Zero external dependency and fast for a single node; would move to Redis sliding window / token bucket for multi-instance deployment.

### 4. What Breaks First at 100,000 Fans?
1. **Single-node WebSocket memory & event loop fan-out** (100k TLS sockets + JSON serialization/writes on one Node process). Fix: horizontally scale WS gateway pods behind a load balancer using Redis pub/sub or NATS + edge fan-out (e.g., Cloudflare/managed WS).
2. **SQLite write lock contention & per-request full-ball-scan scorecard recomputation** (`getAllBalls` on every request). Fix: migrate to PostgreSQL, maintain materialized/cached scorecard snapshots in Redis updated incrementally on each ball write.
3. **Thundering herd reconnects** after a brief network blip (100k clients hitting `SELECT ... WHERE seq > ?` simultaneously). Fix: jittered exponential backoff on client + Redis sorted-set ring buffer of the last ~300 balls so replays never touch the primary DB.
4. **LLM rate limits / cost** on chat moderation & Ask the Match. Fix: deterministic cache/filter layer first, CDN-cached popular Q&A answers invalidated on each new ball, and batched/async moderation queues.
