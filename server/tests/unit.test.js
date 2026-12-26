const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isLegalBall,
  formatOvers,
  calculateRunRate,
  runsToBucket,
  scorePrediction,
  computeScorecard,
} = require('../src/cricket');
const { deterministicModerate, fallbackAskMatch } = require('../src/ai');

test('isLegalBall excludes wides and no-balls', () => {
  assert.equal(isLegalBall(null), true);
  assert.equal(isLegalBall('B'), true);
  assert.equal(isLegalBall('LB'), true);
  assert.equal(isLegalBall('WD'), false);
  assert.equal(isLegalBall('NB'), false);
});

test('formatOvers converts legal balls accurately', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(14), '2.2');
});

test('calculateRunRate handles zero balls and computes CRR', () => {
  assert.equal(calculateRunRate(10, 0), 0);
  assert.equal(calculateRunRate(36, 18), 12);
  assert.equal(calculateRunRate(25, 12), 12.5);
});

test('runsToBucket maps runs into 0-5, 6-10, 11+', () => {
  assert.equal(runsToBucket(0), '0-5');
  assert.equal(runsToBucket(5), '0-5');
  assert.equal(runsToBucket(6), '6-10');
  assert.equal(runsToBucket(10), '6-10');
  assert.equal(runsToBucket(11), '11+');
  assert.equal(runsToBucket(24), '11+');
});

test('scorePrediction awards 10 exact, 3 adjacent, 0 opposite', () => {
  assert.equal(scorePrediction('0-5', '0-5'), 10);
  assert.equal(scorePrediction('6-10', '6-10'), 10);
  assert.equal(scorePrediction('11+', '11+'), 10);
  assert.equal(scorePrediction('0-5', '6-10'), 3);
  assert.equal(scorePrediction('6-10', '11+'), 3);
  assert.equal(scorePrediction('0-5', '11+'), 0);
  assert.equal(scorePrediction('11+', '0-5'), 0);
});

test('computeScorecard counts legal balls only for overs', () => {
  const match = {
    id: 'demo',
    title: 'Test Match',
    team_a: 'India',
    team_b: 'Australia',
    max_overs: 20,
    status: 'live',
  };
  const balls = [
    { seq: 1, innings: 1, over_num: 1, ball_num: 1, batter: 'Rohit', bowler: 'Starc', runs: 4, extra_runs: 0, extra_type: null, is_wicket: 0 },
    { seq: 2, innings: 1, over_num: 1, ball_num: 1, batter: 'Rohit', bowler: 'Starc', runs: 0, extra_runs: 1, extra_type: 'WD', is_wicket: 0 },
    { seq: 3, innings: 1, over_num: 1, ball_num: 2, batter: 'Rohit', bowler: 'Starc', runs: 6, extra_runs: 0, extra_type: null, is_wicket: 0 },
    { seq: 4, innings: 1, over_num: 1, ball_num: 2, batter: 'Rohit', bowler: 'Starc', runs: 1, extra_runs: 1, extra_type: 'NB', is_wicket: 0 },
    { seq: 5, innings: 1, over_num: 1, ball_num: 3, batter: 'Rohit', bowler: 'Starc', runs: 0, extra_runs: 0, extra_type: null, is_wicket: 1, wicket_type: 'bowled' },
  ];

  const sc = computeScorecard(match, balls);
  assert.equal(sc.runs, 13);
  assert.equal(sc.wickets, 1);
  assert.equal(sc.legalBalls, 3);
  assert.equal(sc.overs, '0.3');
  assert.equal(sc.extras, 2);
  assert.equal(sc.fours, 1);
  assert.equal(sc.sixes, 1);
});

test('deterministicModerate blocks abuse and allows normal banter', () => {
  assert.equal(deterministicModerate('What a massive six by Rohit!').blocked, false);
  assert.equal(deterministicModerate('Poor bowling line there').blocked, false);
  assert.equal(deterministicModerate('you are an asshole idiot').blocked, true);
});

test('fallbackAskMatch answers strictly from data and refuses unanswerable questions', () => {
  const facts = {
    totalBallsRecorded: 10,
    battingTeam: 'India',
    score: '18/1',
    overs: '1.4',
    runRate: 10.8,
    totalFours: 2,
    totalSixes: 1,
    extras: 1,
    target: null,
    topBatters: [{ name: 'Virat Kohli', team: 'India', runs: 14, balls: 6, fours: 2, sixes: 1 }],
    topBowlers: [{ name: 'Mitchell Starc', team: 'Australia', wickets: 1, runsConceded: 18, overs: '1.4', economy: 10.8 }],
    recentBalls: [],
  };
  const topAns = fallbackAskMatch('Who is the top scorer?', facts);
  assert.match(topAns, /Virat Kohli/);
  assert.match(topAns, /14 runs/);

  const weatherAns = fallbackAskMatch('What is the weather forecast tomorrow?', facts);
  assert.match(weatherAns, /can't answer|stored ball-by-ball/i);
});
