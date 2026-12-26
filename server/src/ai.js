const { GoogleGenAI } = require('@google/genai');
const config = require('./config');

let genaiClient = null;

function getClient() {
  if (!config.geminiApiKey) return null;
  if (!genaiClient) {
    genaiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return genaiClient;
}

// Fast deterministic safety check so abusive content is always blocked even without Gemini
const ABUSIVE_PATTERNS = [
  /\b(fuck|shit|bitch|asshole|bastard|dickhead|motherfucker|cunt|whore|slut|retard)\b/i,
  /\b(kill yourself|kys|die idiot|i will kill you)\b/i,
  /\b(nigger|faggot|chutiya|madarchod|behenchod|bhosdike|harami|randi)\b/i,
];

function deterministicModerate(text) {
  const lower = String(text || '').trim();
  for (const re of ABUSIVE_PATTERNS) {
    if (re.test(lower)) {
      return { blocked: true, reason: 'Message contains abusive or hateful language.' };
    }
  }
  return { blocked: false, reason: null };
}

/**
 * Moderate fan chat message. Always runs fast deterministic rules first,
 * then optionally consults Gemini if GEMINI_API_KEY is configured.
 */
async function moderateChatMessage(text) {
  const local = deterministicModerate(text);
  if (local.blocked) return local;

  const client = getClient();
  if (!client) return { blocked: false, reason: null };

  try {
    const response = await client.models.generateContent({
      model: config.geminiModel,
      contents: [
        'You are a strict cricket fan chat moderator.',
        'Classify if the following message contains abuse, slurs, harassment, hate speech, threats, or severe profanity.',
        'Normal sports banter like "what a shot!", "poor bowling", "India will win" is ALLOWED.',
        'Reply ONLY with JSON: {"blocked": true/false, "reason": "short reason or null"}',
        `Message: ${JSON.stringify(String(text))}`,
      ].join('\n'),
      config: { temperature: 0, maxOutputTokens: 80 },
    });
    const raw = (response.text || '').trim();
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      if (parsed.blocked) {
        return {
          blocked: true,
          reason: parsed.reason || 'Message flagged by AI moderation.',
        };
      }
    }
  } catch {
    // Fail open only to deterministic result if LLM times out
  }
  return { blocked: false, reason: null };
}

/**
 * Deterministic ball commentary built strictly from the ball data.
 */
function fallbackCommentary(ball) {
  const overLabel = `${ball.over_num - 1}.${ball.ball_num}`;
  if (ball.is_wicket) {
    return `${overLabel}: WICKET! ${ball.bowler} strikes — ${ball.batter} is dismissed (${ball.wicket_type || 'out'}).`;
  }
  if (ball.extra_type === 'WD') {
    return `${overLabel}: Wide delivery from ${ball.bowler}, ${ball.extra_runs} extra run(s) added.`;
  }
  if (ball.extra_type === 'NB') {
    return `${overLabel}: No-ball by ${ball.bowler}! ${ball.runs} off the bat plus free extra.`;
  }
  if (ball.runs === 6) {
    return `${overLabel}: SIX! ${ball.batter} launches ${ball.bowler} cleanly over the rope!`;
  }
  if (ball.runs === 4) {
    return `${overLabel}: FOUR! Crisp stroke from ${ball.batter} off ${ball.bowler} finds the boundary.`;
  }
  if (ball.runs === 0) {
    return `${overLabel}: Dot ball. Tight line from ${ball.bowler} to ${ball.batter}.`;
  }
  return `${overLabel}: ${ball.batter} takes ${ball.runs} run${ball.runs === 1 ? '' : 's'} off ${ball.bowler}.`;
}

/**
 * Generate ONE crisp line of AI commentary strictly from ball data.
 * Never throws and never blocks the live WS fan-out.
 */
async function generateCommentary(ball) {
  const client = getClient();
  if (!client) return fallbackCommentary(ball);

  try {
    const ballFact = {
      over: `${ball.over_num - 1}.${ball.ball_num}`,
      innings: ball.innings,
      batter: ball.batter,
      bowler: ball.bowler,
      runs: ball.runs,
      extraType: ball.extra_type,
      extraRuns: ball.extra_runs,
      isWicket: Boolean(ball.is_wicket),
      wicketType: ball.wicket_type,
    };

    const response = await client.models.generateContent({
      model: config.geminiModel,
      contents: [
        'Write EXACTLY one punchy cricket commentary sentence (max 22 words) describing this delivery.',
        'Use ONLY the facts in the JSON below. Do NOT invent scores, venue details, or player history.',
        JSON.stringify(ballFact),
      ].join('\n'),
      config: { temperature: 0.4, maxOutputTokens: 60 },
    });
    const text = (response.text || '').trim().replace(/\s+/g, ' ');
    return text || fallbackCommentary(ball);
  } catch {
    return fallbackCommentary(ball);
  }
}

/**
 * Deterministic grounded Q&A fallback — answers from stored match facts only,
 * and refuses questions that the match data cannot answer.
 */
function fallbackAskMatch(question, facts) {
  const q = String(question || '').toLowerCase();

  // Explicitly refuse off-topic / unanswerable questions
  const unanswerablePatterns = [
    /\b(weather|rain|temperature|humidity|forecast|pitch report|stadium capacity|ticket|price|salary|net worth|age|birthday|wife|married|tomorrow|next match|world cup winner|who will win|predict)\b/i,
  ];
  if (unanswerablePatterns.some((re) => re.test(q))) {
    return "I can only answer using this match's stored ball-by-ball data, so I can't answer that question.";
  }

  if (facts.totalBallsRecorded === 0) {
    return 'No balls have been bowled yet in this match, so there are no stats available to answer that.';
  }

  if (/top scorer|most runs|highest scorer|best batter|leading run/.test(q)) {
    const top = facts.topBatters[0];
    if (!top) return 'No batting data is recorded yet.';
    return `Top scorer is ${top.name} (${top.team}) with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes).`;
  }

  if (/top bowler|most wickets|best bowler|leading wicket/.test(q)) {
    const top = facts.topBowlers[0];
    if (!top) return 'No bowling data is recorded yet.';
    return `Top bowler is ${top.name} (${top.team}) with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runsConceded} runs in ${top.overs} overs (econ ${top.economy}).`;
  }

  if (/six|6s/.test(q)) {
    return `There have been ${facts.totalSixes} sixes hit so far across the recorded deliveries.`;
  }

  if (/four|4s|boundar/.test(q)) {
    return `There have been ${facts.totalFours} fours and ${facts.totalSixes} sixes hit so far in the match.`;
  }

  if (/run rate|crr|economy/.test(q)) {
    return `${facts.battingTeam}'s current run rate is ${facts.runRate} (${facts.score} in ${facts.overs} overs).`;
  }

  if (/extra|wide|no.?ball/.test(q)) {
    return `The current innings has ${facts.extras} extra runs so far.`;
  }

  if (/score|wicket|over|status|who is batting/.test(q)) {
    let msg = `${facts.battingTeam} are ${facts.score} in ${facts.overs} overs (run rate ${facts.runRate}).`;
    if (facts.target !== null) {
      msg += ` Target is ${facts.target} (need ${facts.requiredRuns} off ${facts.ballsRemaining} balls).`;
    }
    return msg;
  }

  if (/recent|last ball|last over/.test(q)) {
    const summary = facts.recentBalls
      .map((b) => `${b.over}: ${b.isWicket ? 'W' : b.extraType ? `${b.runs}${b.extraType}` : b.runs}`)
      .join(', ');
    return `Last ${facts.recentBalls.length} deliveries: ${summary}.`;
  }

  return `I don't have enough data in the stored match feed to answer that specifically. Current score: ${facts.battingTeam} ${facts.score} in ${facts.overs} overs (top scorer: ${facts.topBatters[0]?.name || 'N/A'} with ${facts.topBatters[0]?.runs ?? 0} runs).`;
}

/**
 * Grounded "Ask the match" Q&A — uses ONLY stored database facts.
 */
async function askTheMatch(question, facts) {
  const q = String(question || '').trim();
  if (!q) return 'Please ask a question about the current match.';

  const client = getClient();
  if (!client) return fallbackAskMatch(q, facts);

  try {
    const response = await client.models.generateContent({
      model: config.geminiModel,
      contents: [
        'You are "Ask the Match", a strictly grounded cricket stats assistant.',
        'RULES:',
        '1. Answer ONLY using the exact JSON facts provided below.',
        '2. NEVER invent, estimate, or guess any number, player, or event.',
        '3. If the question cannot be answered from the JSON facts (e.g. weather, predictions, player bio, salaries, historical records outside this match), refuse clearly in one sentence.',
        '4. Keep answers concise (1-2 sentences).',
        '',
        `MATCH_FACTS_JSON:\n${JSON.stringify(facts)}`,
        '',
        `USER_QUESTION: ${q}`,
      ].join('\n'),
      config: { temperature: 0, maxOutputTokens: 160 },
    });
    const text = (response.text || '').trim();
    return text || fallbackAskMatch(q, facts);
  } catch {
    return fallbackAskMatch(q, facts);
  }
}

/**
 * G2: Generate an AI innings summary with 3 grounded highlights when an innings ends.
 */
async function generateInningsSummary(inningsStats, matchTitle) {
  const topBat = inningsStats.batters[0];
  const topBowl = inningsStats.bowlers[0];

  const fallback = {
    summary: `${inningsStats.battingTeam} finished on ${inningsStats.runs}/${inningsStats.wickets} in ${inningsStats.overs} overs (RR ${inningsStats.runRate}).`,
    highlights: [
      topBat
        ? `Top batter: ${topBat.name} scored ${topBat.runs} off ${topBat.balls} balls (${topBat.fours} fours, ${topBat.sixes} sixes).`
        : `${inningsStats.battingTeam} posted ${inningsStats.runs} total runs.`,
      topBowl
        ? `Standout bowler: ${topBowl.name} took ${topBowl.wickets}/${topBowl.runs} in ${topBowl.overs} overs.`
        : `${inningsStats.wickets} wickets fell across the innings.`,
      `Boundaries & extras: ${inningsStats.fours} fours, ${inningsStats.sixes} sixes, and ${inningsStats.extras} extras.`,
    ],
  };

  const client = getClient();
  if (!client) return fallback;

  try {
    const payload = {
      matchTitle,
      battingTeam: inningsStats.battingTeam,
      bowlingTeam: inningsStats.bowlingTeam,
      score: `${inningsStats.runs}/${inningsStats.wickets}`,
      overs: inningsStats.overs,
      runRate: inningsStats.runRate,
      fours: inningsStats.fours,
      sixes: inningsStats.sixes,
      extras: inningsStats.extras,
      topBatters: inningsStats.batters.slice(0, 3),
      topBowlers: inningsStats.bowlers.slice(0, 3),
    };
    const response = await client.models.generateContent({
      model: config.geminiModel,
      contents: [
        'Summarize this completed cricket innings using ONLY the JSON facts provided.',
        'Return ONLY valid JSON: {"summary": "1 sentence", "highlights": ["highlight 1", "highlight 2", "highlight 3"]}',
        JSON.stringify(payload),
      ].join('\n'),
      config: { temperature: 0.2, maxOutputTokens: 200 },
    });
    const raw = (response.text || '').trim();
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      if (parsed.summary && Array.isArray(parsed.highlights) && parsed.highlights.length >= 3) {
        return {
          summary: String(parsed.summary),
          highlights: parsed.highlights.slice(0, 3).map(String),
        };
      }
    }
  } catch {
    // Use grounded fallback
  }
  return fallback;
}

module.exports = {
  deterministicModerate,
  moderateChatMessage,
  fallbackCommentary,
  generateCommentary,
  fallbackAskMatch,
  askTheMatch,
  generateInningsSummary,
};
