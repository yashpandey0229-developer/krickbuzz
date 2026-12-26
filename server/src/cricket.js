/**
 * Pure cricket domain logic — zero I/O, easy to unit test and explain.
 */

const VALID_BUCKETS = ['0-5', '6-10', '11+'];

/**
 * Determine if a delivery counts as a legal ball in an over.
 * Wides and No-Balls do NOT count toward the 6 legal balls of an over.
 */
function isLegalBall(extraType) {
  return extraType !== 'WD' && extraType !== 'NB';
}

/**
 * Format legal ball count into standard cricket overs notation (e.g. 14 -> "2.2").
 */
function formatOvers(legalBalls) {
  const completed = Math.floor(legalBalls / 6);
  const remainder = legalBalls % 6;
  return `${completed}.${remainder}`;
}

/**
 * Calculate run rate rounded to 2 decimal places.
 */
function calculateRunRate(runs, legalBalls) {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

/**
 * Map runs scored in an over to the prediction bucket.
 */
function runsToBucket(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Score a prediction bucket against the actual bucket.
 * Exact match: 10 pts | Adjacent bucket: 3 pts | Opposite: 0 pts
 */
function scorePrediction(predictedBucket, actualBucket) {
  if (!VALID_BUCKETS.includes(predictedBucket) || !VALID_BUCKETS.includes(actualBucket)) {
    return 0;
  }
  const diff = Math.abs(
    VALID_BUCKETS.indexOf(predictedBucket) - VALID_BUCKETS.indexOf(actualBucket)
  );
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

/**
 * Compute full scoreboard, batting stats, bowling stats, and current over pills
 * strictly from stored ball records (single source of truth).
 */
function computeScorecard(match, balls) {
  const inningsData = {
    1: initInnings(match.team_a, match.team_b),
    2: initInnings(match.team_b, match.team_a),
  };

  for (const ball of balls) {
    const innNum = ball.innings === 2 ? 2 : 1;
    const inn = inningsData[innNum];
    const totalRuns = Number(ball.runs || 0) + Number(ball.extra_runs || 0);
    const batRuns = Number(ball.runs || 0);
    const extraRuns = Number(ball.extra_runs || 0);
    const extraType = ball.extra_type || null;
    const legal = isLegalBall(extraType);

    inn.runs += totalRuns;
    inn.extras += extraRuns;
    if (legal) inn.legalBalls += 1;
    if (ball.is_wicket) inn.wickets += 1;
    if (batRuns === 4 && !extraType) inn.fours += 1;
    if (batRuns === 6 && !extraType) inn.sixes += 1;

    // Track batter stats
    const batter = ball.batter || 'Unknown Batter';
    if (!inn.batters[batter]) {
      inn.batters[batter] = {
        name: batter,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: 'not out',
      };
    }
    inn.batters[batter].runs += batRuns;
    if (extraType !== 'WD') inn.batters[batter].balls += 1;
    if (batRuns === 4 && !extraType) inn.batters[batter].fours += 1;
    if (batRuns === 6 && !extraType) inn.batters[batter].sixes += 1;
    if (ball.is_wicket) {
      inn.batters[batter].out = true;
      inn.batters[batter].dismissal = ball.wicket_type
        ? `${ball.wicket_type} b ${ball.bowler}`
        : `out b ${ball.bowler}`;
    }

    // Track bowler stats
    const bowler = ball.bowler || 'Unknown Bowler';
    if (!inn.bowlers[bowler]) {
      inn.bowlers[bowler] = {
        name: bowler,
        runs: 0,
        legalBalls: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
      };
    }
    if (extraType === 'WD') inn.bowlers[bowler].wides += 1;
    if (extraType === 'NB') inn.bowlers[bowler].noBalls += 1;
    inn.bowlers[bowler].runs += totalRuns;
    if (legal) inn.bowlers[bowler].legalBalls += 1;
    if (ball.is_wicket && ball.wicket_type !== 'run out') {
      inn.bowlers[bowler].wickets += 1;
    }

    // Track over-by-over summary
    const overNum = ball.over_num;
    if (!inn.overMap[overNum]) {
      inn.overMap[overNum] = { over: overNum, runs: 0, wickets: 0, legalBalls: 0, pills: [] };
    }
    const ov = inn.overMap[overNum];
    ov.runs += totalRuns;
    if (legal) ov.legalBalls += 1;
    if (ball.is_wicket) ov.wickets += 1;
    ov.pills.push(formatBallPill(ball));
  }

  const currentInningsNum = balls.length > 0 ? balls[balls.length - 1].innings : 1;
  const activeInn = inningsData[currentInningsNum];

  // Determine next legal delivery over number for prediction locking
  const maxLegalBalls = activeInn.legalBalls;
  const completedOvers = Math.floor(maxLegalBalls / 6);
  const currentOverNum = completedOvers + 1;
  const ballInOver = maxLegalBalls % 6;

  // Format innings output
  const formatInn = (inn, num) => {
    const battersList = Object.values(inn.batters)
      .map((b) => ({
        ...b,
        strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.runs - a.runs || a.balls - b.balls);

    const bowlersList = Object.values(inn.bowlers)
      .map((bw) => ({
        ...bw,
        overs: formatOvers(bw.legalBalls),
        economy: calculateRunRate(bw.runs, bw.legalBalls),
      }))
      .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);

    const oversSummary = Object.values(inn.overMap).sort((a, b) => a.over - b.over);

    return {
      innings: num,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      overs: formatOvers(inn.legalBalls),
      runRate: calculateRunRate(inn.runs, inn.legalBalls),
      extras: inn.extras,
      fours: inn.fours,
      sixes: inn.sixes,
      batters: battersList,
      bowlers: bowlersList,
      oversSummary,
    };
  };

  const inn1 = formatInn(inningsData[1], 1);
  const inn2 = formatInn(inningsData[2], 2);
  const activeFormatted = currentInningsNum === 2 ? inn2 : inn1;

  // Current over pills
  const activeOverObj = activeFormatted.oversSummary.find((o) => o.over === currentOverNum);
  const lastCompletedOverObj = activeFormatted.oversSummary.find(
    (o) => o.over === completedOvers
  );

  // Target & required run rate for 2nd innings
  let target = null;
  let requiredRuns = null;
  let ballsRemaining = null;
  let requiredRunRate = null;
  if (currentInningsNum === 2 && inn1.legalBalls > 0) {
    target = inn1.runs + 1;
    requiredRuns = Math.max(0, target - inn2.runs);
    ballsRemaining = Math.max(0, match.max_overs * 6 - inn2.legalBalls);
    requiredRunRate = ballsRemaining > 0 ? calculateRunRate(requiredRuns, ballsRemaining) : 0;
  }

  return {
    matchId: match.id,
    title: match.title,
    teamA: match.team_a,
    teamB: match.team_b,
    maxOvers: match.max_overs,
    status: match.status,
    currentInnings: currentInningsNum,
    runs: activeFormatted.runs,
    wickets: activeFormatted.wickets,
    legalBalls: activeFormatted.legalBalls,
    overs: activeFormatted.overs,
    runRate: activeFormatted.runRate,
    extras: activeFormatted.extras,
    fours: activeFormatted.fours,
    sixes: activeFormatted.sixes,
    battingTeam: activeFormatted.battingTeam,
    bowlingTeam: activeFormatted.bowlingTeam,
    target,
    requiredRuns,
    ballsRemaining,
    requiredRunRate,
    lastSeq: balls.length > 0 ? balls[balls.length - 1].seq : 0,
    currentOver: currentOverNum,
    ballInOver,
    currentOverPills: activeOverObj
      ? activeOverObj.pills
      : lastCompletedOverObj
      ? lastCompletedOverObj.pills
      : [],
    innings: [inn1, inn2],
  };
}

function initInnings(battingTeam, bowlingTeam) {
  return {
    battingTeam,
    bowlingTeam,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: 0,
    fours: 0,
    sixes: 0,
    batters: {},
    bowlers: {},
    overMap: {},
  };
}

function formatBallPill(ball) {
  if (ball.is_wicket) return 'W';
  if (ball.extra_type === 'WD') return ball.extra_runs > 1 ? `${ball.extra_runs}WD` : 'WD';
  if (ball.extra_type === 'NB') return ball.runs > 0 ? `${ball.runs + 1}NB` : 'NB';
  return String(ball.runs || 0);
}

/**
 * Build strictly grounded match facts object for "Ask the match" AI Q&A.
 */
function buildMatchFacts(match, balls) {
  const scorecard = computeScorecard(match, balls);
  const allBatters = {};
  const allBowlers = {};

  for (const inn of scorecard.innings) {
    for (const b of inn.batters) {
      if (!allBatters[b.name]) {
        allBatters[b.name] = {
          name: b.name,
          team: inn.battingTeam,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
        };
      }
      allBatters[b.name].runs += b.runs;
      allBatters[b.name].balls += b.balls;
      allBatters[b.name].fours += b.fours;
      allBatters[b.name].sixes += b.sixes;
    }
    for (const bw of inn.bowlers) {
      if (!allBowlers[bw.name]) {
        allBowlers[bw.name] = {
          name: bw.name,
          team: inn.bowlingTeam,
          wickets: 0,
          runsConceded: 0,
          legalBalls: 0,
        };
      }
      allBowlers[bw.name].wickets += bw.wickets;
      allBowlers[bw.name].runsConceded += bw.runs;
      allBowlers[bw.name].legalBalls += bw.legalBalls;
    }
  }

  const topBatters = Object.values(allBatters)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, 5);

  const topBowlers = Object.values(allBowlers)
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
    .slice(0, 5)
    .map((bw) => ({
      ...bw,
      overs: formatOvers(bw.legalBalls),
      economy: calculateRunRate(bw.runsConceded, bw.legalBalls),
    }));

  const recentBalls = balls.slice(-6).map((b) => ({
    seq: b.seq,
    innings: b.innings,
    over: `${b.over_num - 1}.${b.ball_num}`,
    batter: b.batter,
    bowler: b.bowler,
    runs: b.runs,
    extraType: b.extra_type,
    isWicket: Boolean(b.is_wicket),
  }));

  return {
    matchTitle: match.title,
    teamA: match.team_a,
    teamB: match.team_b,
    status: match.status,
    currentInnings: scorecard.currentInnings,
    battingTeam: scorecard.battingTeam,
    bowlingTeam: scorecard.bowlingTeam,
    score: `${scorecard.runs}/${scorecard.wickets}`,
    overs: scorecard.overs,
    runRate: scorecard.runRate,
    extras: scorecard.extras,
    totalFours: scorecard.innings.reduce((s, i) => s + i.fours, 0),
    totalSixes: scorecard.innings.reduce((s, i) => s + i.sixes, 0),
    totalBallsRecorded: balls.length,
    target: scorecard.target,
    requiredRuns: scorecard.requiredRuns,
    ballsRemaining: scorecard.ballsRemaining,
    topBatters,
    topBowlers,
    recentBalls,
    inningsSummary: scorecard.innings.map((i) => ({
      innings: i.innings,
      battingTeam: i.battingTeam,
      score: `${i.runs}/${i.wickets}`,
      overs: i.overs,
      runRate: i.runRate,
      fours: i.fours,
      sixes: i.sixes,
    })),
  };
}

module.exports = {
  VALID_BUCKETS,
  isLegalBall,
  formatOvers,
  calculateRunRate,
  runsToBucket,
  scorePrediction,
  computeScorecard,
  formatBallPill,
  buildMatchFacts,
};
