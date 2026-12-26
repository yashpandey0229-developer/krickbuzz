const express = require('express');
const {
  getDb,
  getMatch,
  getAllMatches,
  getBalls,
  getAllBalls,
  getLeaderboard,
  getRecentChat,
  getInningsSummaries,
} = require('../db');
const { requireAuth, requireAdmin, optionalAuth } = require('../auth');
const { VALID_BUCKETS, computeScorecard, buildMatchFacts } = require('../cricket');
const { moderateChatMessage, askTheMatch } = require('../ai');
const { serializeBall, broadcast } = require('../wsHub');
const { simulateNextBall } = require('../simulator');
const { getPublicKey, saveSubscription } = require('../push');

const router = express.Router();

// Sliding-window rate limit map: `${userId}:${matchId}` -> array of timestamps (ms)
const chatRateLimitMap = new Map();
const CHAT_LIMIT_MAX = 5;
const CHAT_LIMIT_WINDOW_MS = 10_000;

function checkChatRateLimit(userId, matchId) {
  const key = `${userId}:${matchId}`;
  const now = Date.now();
  const recent = (chatRateLimitMap.get(key) || []).filter(
    (ts) => now - ts < CHAT_LIMIT_WINDOW_MS
  );
  if (recent.length >= CHAT_LIMIT_MAX) {
    const oldest = recent[0];
    const retryAfterMs = Math.max(200, CHAT_LIMIT_WINDOW_MS - (now - oldest));
    chatRateLimitMap.set(key, recent);
    return { allowed: false, retryAfterMs };
  }
  recent.push(now);
  chatRateLimitMap.set(key, recent);
  return { allowed: true, remaining: CHAT_LIMIT_MAX - recent.length };
}

// GET /api/matches
router.get('/', (_req, res) => {
  const matches = getAllMatches().map((m) => {
    const balls = getAllBalls(m.id);
    const scorecard = computeScorecard(m, balls);
    return {
      id: m.id,
      title: m.title,
      teamA: m.team_a,
      teamB: m.team_b,
      maxOvers: m.max_overs,
      status: m.status,
      venue: m.venue,
      scorecard,
    };
  });
  res.json({ matches });
});

// GET /api/matches/:id
router.get('/:id', (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const balls = getAllBalls(match.id);
  const scorecard = computeScorecard(match, balls);
  const summaries = getInningsSummaries(match.id);
  res.json({
    id: match.id,
    title: match.title,
    teamA: match.team_a,
    teamB: match.team_b,
    maxOvers: match.max_overs,
    status: match.status,
    venue: match.venue,
    scorecard,
    summaries,
  });
});

// GET /api/matches/:id/balls?since=<seq>
router.get('/:id/balls', (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const sinceSeq = Number(req.query.since ?? 0);
  const safeSince = Number.isFinite(sinceSeq) && sinceSeq > 0 ? Math.floor(sinceSeq) : 0;
  const rows = getBalls(match.id, safeSince);
  const balls = rows.map(serializeBall);
  res.json({ balls });
});

// GET /api/matches/:id/predictions/me (convenience for UI)
router.get('/:id/predictions/me', requireAuth, (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const predictions = getDb()
    .prepare(
      `SELECT id, innings, over, bucket, actual_runs AS actualRuns, actual_bucket AS actualBucket,
              points_awarded AS pointsAwarded, scored_at AS scoredAt, created_at AS createdAt
       FROM predictions
       WHERE match_id = ? AND user_id = ?
       ORDER BY innings DESC, over DESC`
    )
    .all(match.id, req.user.id);
  res.json({ predictions });
});

// POST /api/matches/:id/predictions { innings, over, bucket }
router.post('/:id/predictions', requireAuth, (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const innings = parseInt(req.body?.innings, 10);
  const over = parseInt(req.body?.over, 10);
  const bucket = String(req.body?.bucket || '').trim();

  if (![1, 2].includes(innings)) {
    return res.status(400).json({ error: 'innings must be 1 or 2.' });
  }
  if (!Number.isInteger(over) || over < 1 || over > match.max_overs) {
    return res.status(400).json({ error: `over must be between 1 and ${match.max_overs}.` });
  }
  if (!VALID_BUCKETS.includes(bucket)) {
    return res.status(400).json({ error: 'bucket must be one of "0-5", "6-10", or "11+".' });
  }

  const db = getDb();
  // Lock check: prediction is locked as soon as the first ball of that (innings, over) is bowled
  const overStarted = db
    .prepare('SELECT id FROM balls WHERE match_id = ? AND innings = ? AND over_num = ? LIMIT 1')
    .get(match.id, innings, over);

  if (overStarted) {
    return res.status(409).json({
      error: `Predictions for innings ${innings}, over ${over} are locked because the over has already started.`,
    });
  }

  // Also check if match has already moved past this innings
  const balls = getAllBalls(match.id);
  const scorecard = computeScorecard(match, balls);
  if (innings < scorecard.currentInnings) {
    return res.status(409).json({
      error: `Innings ${innings} has already concluded.`,
    });
  }

  try {
    const result = db
      .prepare(
        `INSERT INTO predictions (match_id, user_id, innings, over, bucket)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(match.id, req.user.id, innings, over, bucket);

    const prediction = db
      .prepare(
        `SELECT id, match_id AS matchId, user_id AS userId, innings, over, bucket, created_at AS createdAt
         FROM predictions WHERE id = ?`
      )
      .get(result.lastInsertRowid);

    // Push updated leaderboard count
    broadcast(match.id, {
      type: 'leaderboard',
      matchId: match.id,
      leaderboard: getLeaderboard(match.id),
    });

    return res.status(201).json({ prediction });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({
        error: `You already submitted a prediction for innings ${innings}, over ${over}.`,
      });
    }
    return res.status(500).json({ error: 'Failed to save prediction.' });
  }
});

// GET /api/matches/:id/leaderboard
router.get('/:id/leaderboard', (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const leaderboard = getLeaderboard(match.id);
  res.json({ leaderboard });
});

// GET /api/matches/:id/chat
router.get('/:id/chat', (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const messages = getRecentChat(match.id, 60);
  res.json({ messages });
});

// POST /api/matches/:id/chat { text }
router.post('/:id/chat', requireAuth, async (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const text = String(req.body?.text || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'Message text cannot be empty.' });
  }
  if (text.length > 300) {
    return res.status(400).json({ error: 'Message must be 300 characters or fewer.' });
  }

  // Rate limit: 5 messages per 10 seconds per user per match
  const rl = checkChatRateLimit(req.user.id, match.id);
  if (!rl.allowed) {
    return res.status(429).json({
      error: 'Rate limit exceeded: max 5 messages per 10 seconds.',
      retryAfterMs: rl.retryAfterMs,
    });
  }

  // AI moderation blocks abusive messages with HTTP 422
  const mod = await moderateChatMessage(text);
  if (mod.blocked) {
    return res.status(422).json({
      error: mod.reason || 'Message blocked by AI moderation.',
      moderated: true,
    });
  }

  const db = getDb();
  const result = db
    .prepare(
      'INSERT INTO chat_messages (match_id, user_id, user_name, text) VALUES (?, ?, ?, ?)'
    )
    .run(match.id, req.user.id, req.user.name, text);

  const message = db
    .prepare(
      `SELECT id, match_id AS matchId, user_id AS userId, user_name AS userName, text, created_at AS createdAt
       FROM chat_messages WHERE id = ?`
    )
    .get(result.lastInsertRowid);

  broadcast(match.id, { type: 'chat', matchId: match.id, message });
  return res.status(201).json({ message });
});

// POST /api/matches/:id/ask { question }
router.post('/:id/ask', optionalAuth, async (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  const question = String(req.body?.question || '').trim();
  if (!question) {
    return res.status(400).json({ error: 'question is required.' });
  }

  const balls = getAllBalls(match.id);
  const facts = buildMatchFacts(match, balls);
  const answer = await askTheMatch(question, facts);

  return res.json({ answer });
});

// POST /api/matches/:id/simulate (admin only)
router.post('/:id/simulate', requireAdmin, async (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });

  try {
    const override =
      req.body && Object.keys(req.body).length > 0 ? req.body : null;
    const { ball, scorecard } = await simulateNextBall(match.id, override);
    return res.status(201).json({
      ball: serializeBall(ball),
      scorecard,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to simulate delivery.' });
  }
});

// GET /api/matches/:id/summaries (G2: AI innings summaries)
router.get('/:id/summaries', (req, res) => {
  const match = getMatch(req.params.id);
  if (!match) return res.status(404).json({ error: 'Match not found' });
  res.json({ summaries: getInningsSummaries(match.id) });
});

// Bonus: Web Push endpoints
router.get('/:id/push/key', (_req, res) => {
  res.json({ publicKey: getPublicKey() });
});

router.post('/:id/push/subscribe', optionalAuth, (req, res) => {
  try {
    saveSubscription(req.body?.subscription || req.body, req.user?.id || null);
    res.status(201).json({ subscribed: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
