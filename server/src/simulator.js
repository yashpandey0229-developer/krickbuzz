const config = require('./config');
const { getDb, getMatch, getAllBalls, getLastSeq, getLeaderboard } = require('./db');
const {
  isLegalBall,
  runsToBucket,
  scorePrediction,
  computeScorecard,
} = require('./cricket');
const { generateCommentary, generateInningsSummary, fallbackCommentary } = require('./ai');
const { broadcast, broadcastBall } = require('./wsHub');
const { notifyWicket } = require('./push');

const TEAM_ROSTERS = {
  India: {
    batters: [
      'Rohit Sharma',
      'Yashasvi Jaiswal',
      'Virat Kohli',
      'Suryakumar Yadav',
      'Rishabh Pant',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Axar Patel',
    ],
    bowlers: ['Jasprit Bumrah', 'Arshdeep Singh', 'Mohammed Siraj', 'Kuldeep Yadav', 'Hardik Pandya'],
  },
  Australia: {
    batters: [
      'Travis Head',
      'David Warner',
      'Mitchell Marsh',
      'Glenn Maxwell',
      'Marcus Stoinis',
      'Tim David',
      'Matthew Wade',
      'Pat Cummins',
    ],
    bowlers: ['Mitchell Starc', 'Pat Cummins', 'Josh Hazlewood', 'Adam Zampa', 'Glenn Maxwell'],
  },
};

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'caught behind', 'run out'];

function pickRoster(teamName, type) {
  const roster = TEAM_ROSTERS[teamName] || TEAM_ROSTERS.India;
  return roster[type];
}

function generateDeliveryOutcome(override = null) {
  if (override && typeof override === 'object') {
    const runs = Number(override.runs ?? 0);
    const extraType = override.extraType || null;
    const extraRuns = Number(
      override.extraRuns ?? (extraType === 'WD' || extraType === 'NB' ? 1 : 0)
    );
    const isWicket = Boolean(override.isWicket);
    const wicketType = isWicket ? override.wicketType || 'caught' : null;
    return { runs, extraType, extraRuns, isWicket, wicketType };
  }

  const r = Math.random();
  if (r < 0.06) {
    return {
      runs: 0,
      extraType: null,
      extraRuns: 0,
      isWicket: true,
      wicketType: WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)],
    };
  }
  if (r < 0.11) {
    return { runs: 0, extraType: 'WD', extraRuns: 1, isWicket: false, wicketType: null };
  }
  if (r < 0.13) {
    const batRuns = Math.random() < 0.4 ? 4 : Math.random() < 0.5 ? 1 : 0;
    return { runs: batRuns, extraType: 'NB', extraRuns: 1, isWicket: false, wicketType: null };
  }
  if (r < 0.37) return { runs: 0, extraType: null, extraRuns: 0, isWicket: false, wicketType: null };
  if (r < 0.67) return { runs: 1, extraType: null, extraRuns: 0, isWicket: false, wicketType: null };
  if (r < 0.77) return { runs: 2, extraType: null, extraRuns: 0, isWicket: false, wicketType: null };
  if (r < 0.90) return { runs: 4, extraType: null, extraRuns: 0, isWicket: false, wicketType: null };
  return { runs: 6, extraType: null, extraRuns: 0, isWicket: false, wicketType: null };
}

/**
 * Score all predictions for a completed over.
 */
function scoreCompletedOver(matchId, innings, overNum) {
  const db = getDb();
  const overBalls = db
    .prepare('SELECT runs, extra_runs FROM balls WHERE match_id = ? AND innings = ? AND over_num = ?')
    .all(matchId, innings, overNum);

  const actualRuns = overBalls.reduce(
    (sum, b) => sum + Number(b.runs || 0) + Number(b.extra_runs || 0),
    0
  );
  const actualBucket = runsToBucket(actualRuns);

  const pending = db
    .prepare(
      'SELECT id, bucket FROM predictions WHERE match_id = ? AND innings = ? AND over = ? AND scored_at IS NULL'
    )
    .all(matchId, innings, overNum);

  if (pending.length === 0) return null;

  const updateStmt = db.prepare(
    `UPDATE predictions
     SET actual_runs = ?, actual_bucket = ?, points_awarded = ?, scored_at = datetime('now')
     WHERE id = ?`
  );

  for (const pred of pending) {
    const pts = scorePrediction(pred.bucket, actualBucket);
    updateStmt.run(actualRuns, actualBucket, pts, pred.id);
  }

  const leaderboard = getLeaderboard(matchId);
  broadcast(matchId, {
    type: 'leaderboard',
    matchId,
    innings,
    scoredOver: overNum,
    actualRuns,
    actualBucket,
    leaderboard,
  });

  return { actualRuns, actualBucket, scoredCount: pending.length };
}

/**
 * Reset the demo match so it loops forever after completing both innings.
 */
function resetMatchForLoop(matchId) {
  const db = getDb();
  db.prepare('DELETE FROM balls WHERE match_id = ?').run(matchId);
  db.prepare('DELETE FROM innings_summaries WHERE match_id = ?').run(matchId);
  db.prepare('DELETE FROM predictions WHERE match_id = ?').run(matchId);
  db.prepare("UPDATE matches SET status = 'live' WHERE id = ?").run(matchId);
  broadcast(matchId, {
    type: 'match_reset',
    matchId,
    message: 'Match finished — starting a fresh live innings!',
  });
}

/**
 * Simulate and persist the next single delivery for a match.
 * Broadcasts the ball immediately (non-blocking), then generates AI commentary asynchronously.
 */
async function simulateNextBall(matchId = 'demo', override = null) {
  const db = getDb();
  const match = getMatch(matchId);
  if (!match) {
    throw new Error(`Match not found: ${matchId}`);
  }

  let balls = getAllBalls(matchId);
  let scorecard = computeScorecard(match, balls);

  // Check if previous innings ended and we need to transition or loop
  const activeInn = scorecard.innings[scorecard.currentInnings - 1];
  const inningsEnded =
    activeInn.wickets >= 10 || activeInn.legalBalls >= match.max_overs * 6;
  const chaseWon =
    scorecard.currentInnings === 2 &&
    scorecard.target !== null &&
    scorecard.runs >= scorecard.target;

  if ((scorecard.currentInnings === 2 && (inningsEnded || chaseWon)) && !override) {
    // Loop always-live demo match cleanly
    resetMatchForLoop(matchId);
    balls = [];
    scorecard = computeScorecard(match, balls);
  }

  let nextInnings = scorecard.currentInnings;
  let completedLegalBallsInInn = scorecard.innings[nextInnings - 1].legalBalls;
  let wicketsInInn = scorecard.innings[nextInnings - 1].wickets;

  if (nextInnings === 1 && inningsEnded && !override) {
    nextInnings = 2;
    completedLegalBallsInInn = 0;
    wicketsInInn = 0;
  }

  const battingTeam = nextInnings === 1 ? match.team_a : match.team_b;
  const bowlingTeam = nextInnings === 1 ? match.team_b : match.team_a;
  const battersList = pickRoster(battingTeam, 'batters');
  const bowlersList = pickRoster(bowlingTeam, 'bowlers');

  const outcome = generateDeliveryOutcome(override);
  const legal = isLegalBall(outcome.extraType);

  const overNum = Math.floor(completedLegalBallsInInn / 6) + 1;
  const ballNum = legal ? (completedLegalBallsInInn % 6) + 1 : (completedLegalBallsInInn % 6);

  const strikerIndex = Math.min(
    battersList.length - 1,
    wicketsInInn + (Math.random() < 0.45 ? 0 : 1)
  );
  const batter = override?.batter || battersList[strikerIndex];
  const bowler = override?.bowler || bowlersList[(overNum - 1) % bowlersList.length];

  const seq = getLastSeq(matchId) + 1;
  const initialCommentary = fallbackCommentary({
    over_num: overNum,
    ball_num: ballNum,
    batter,
    bowler,
    runs: outcome.runs,
    extra_type: outcome.extraType,
    extra_runs: outcome.extraRuns,
    is_wicket: outcome.isWicket ? 1 : 0,
    wicket_type: outcome.wicketType,
  });

  db.prepare(
    `INSERT INTO balls
      (match_id, seq, innings, over_num, ball_num, batter, bowler, runs, extra_runs, extra_type, is_wicket, wicket_type, commentary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    matchId,
    seq,
    nextInnings,
    overNum,
    ballNum,
    batter,
    bowler,
    outcome.runs,
    outcome.extraRuns,
    outcome.extraType,
    outcome.isWicket ? 1 : 0,
    outcome.wicketType,
    initialCommentary
  );

  const savedBall = db
    .prepare('SELECT * FROM balls WHERE match_id = ? AND seq = ?')
    .get(matchId, seq);

  // Immediately broadcast ball to every connected WebSocket client (< 10ms)
  broadcastBall(savedBall);

  // Recompute scorecard from DB (single source of truth) and broadcast snapshot
  const updatedBalls = [...balls, savedBall];
  const updatedScorecard = computeScorecard(match, updatedBalls);
  broadcast(matchId, { type: 'scorecard', matchId, scorecard: updatedScorecard });

  // Score predictions automatically when an over completes (6th legal ball)
  const newInnStats = updatedScorecard.innings[nextInnings - 1];
  if (legal && newInnStats.legalBalls > 0 && newInnStats.legalBalls % 6 === 0) {
    scoreCompletedOver(matchId, nextInnings, overNum);
  }

  // Trigger non-blocking Web Push on wicket
  if (savedBall.is_wicket) {
    notifyWicket(match, savedBall, updatedScorecard).catch(() => {});
  }

  // Trigger non-blocking AI commentary refinement
  generateCommentary(savedBall)
    .then((aiText) => {
      if (aiText && aiText !== initialCommentary) {
        db.prepare('UPDATE balls SET commentary = ? WHERE match_id = ? AND seq = ?').run(
          aiText,
          matchId,
          seq
        );
        broadcast(matchId, {
          type: 'commentary',
          matchId,
          seq,
          commentary: aiText,
        });
      }
    })
    .catch(() => {});

  // G2: Generate AI innings summary with 3 highlights when innings ends
  const nowEnded =
    newInnStats.wickets >= 10 || newInnStats.legalBalls >= match.max_overs * 6;
  if (nowEnded) {
    const existingSummary = db
      .prepare('SELECT id FROM innings_summaries WHERE match_id = ? AND innings = ?')
      .get(matchId, nextInnings);
    if (!existingSummary) {
      generateInningsSummary(newInnStats, match.title)
        .then((sumObj) => {
          db.prepare(
            `INSERT OR IGNORE INTO innings_summaries (match_id, innings, summary, highlights_json)
             VALUES (?, ?, ?, ?)`
          ).run(matchId, nextInnings, sumObj.summary, JSON.stringify(sumObj.highlights));
          broadcast(matchId, {
            type: 'innings_summary',
            matchId,
            innings: nextInnings,
            summary: sumObj.summary,
            highlights: sumObj.highlights,
          });
        })
        .catch(() => {});
    }
  }

  return { ball: savedBall, scorecard: updatedScorecard };
}

let simulatorTimer = null;

function startSimulator() {
  if (!config.simulatorEnabled || simulatorTimer) return;
  const interval = Math.max(1000, config.simulatorIntervalMs || 2500);
  // Seed a few initial deliveries if DB is empty so visitors immediately see action
  if (getLastSeq('demo') === 0) {
    (async () => {
      for (let i = 0; i < 4; i++) {
        try {
          await simulateNextBall('demo');
        } catch {
          // ignore
        }
      }
    })();
  }

  simulatorTimer = setInterval(() => {
    simulateNextBall('demo').catch((err) => {
      console.error('[simulator] error:', err.message);
    });
  }, interval);

  console.log(`[simulator] Always-live demo match running every ${interval}ms`);
}

function stopSimulator() {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
}

module.exports = {
  simulateNextBall,
  scoreCompletedOver,
  startSimulator,
  stopSimulator,
};
