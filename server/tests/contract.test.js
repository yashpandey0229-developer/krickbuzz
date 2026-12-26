const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { WebSocket } = require('ws');

// Configure isolated in-memory DB and disable auto-simulator for deterministic contract tests
process.env.DB_PATH = ':memory:';
process.env.SIMULATOR_ENABLED = 'false';
process.env.GEMINI_API_KEY = '';
process.env.JWT_SECRET = 'test-secret-contract-suite';

const { createApp } = require('../src/index');
const { attachWebSocketServer, closeWebSocketServer } = require('../src/wsHub');
const { closeDb } = require('../src/db');

let server;
let baseUrl;
let wsBaseUrl;
let fanToken;
let fan2Token;
let adminToken;

test.before(async () => {
  const app = createApp();
  server = http.createServer(app);
  attachWebSocketServer(server);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  wsBaseUrl = `ws://127.0.0.1:${port}`;
});

test.after(async () => {
  closeWebSocketServer();
  await new Promise((resolve) => server.close(resolve));
  closeDb();
});

async function api(path, opts = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

test('GET /api/health returns ok', async () => {
  const { status, body } = await api('/api/health');
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'ok' });
});

test('Auth: signup, login, and role enforcement', async () => {
  const s1 = await api('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email: 'fan1@test.com', password: 'password123', name: 'Fan One', role: 'admin' }),
  });
  assert.equal(s1.status, 201);
  assert.ok(s1.body.token);
  assert.equal(s1.body.user.role, 'fan', 'public signup must never grant admin');
  fanToken = s1.body.token;

  const s2 = await api('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email: 'fan2@test.com', password: 'password123', name: 'Fan Two' }),
  });
  assert.equal(s2.status, 201);
  fan2Token = s2.body.token;

  const lAdmin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@krikbuzz.live', password: 'Admin@12345' }),
  });
  assert.equal(lAdmin.status, 200);
  assert.equal(lAdmin.body.user.role, 'admin');
  adminToken = lAdmin.body.token;

  // Fan cannot simulate
  const forbid = await api('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
  });
  assert.equal(forbid.status, 403);
});

test('GET /api/matches includes demo match', async () => {
  const { status, body } = await api('/api/matches');
  assert.equal(status, 200);
  assert.ok(Array.isArray(body.matches));
  assert.ok(body.matches.some((m) => m.id === 'demo'));
});

test('Predictions: lock, no double prediction, auto scoring, leaderboard', async () => {
  // Predict over 1 before any ball is bowled
  const p1 = await api('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
  });
  assert.equal(p1.status, 201);

  // Fan 2 predicts 11+
  const p2 = await api('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fan2Token}` },
    body: JSON.stringify({ innings: 1, over: 1, bucket: '11+' }),
  });
  assert.equal(p2.status, 201);

  // Double prediction blocked
  const dup = await api('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
  });
  assert.equal(dup.status, 409);

  // Admin simulates 1st ball (1 run) -> over 1 is now locked
  const b1 = await api('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ runs: 1 }),
  });
  assert.equal(b1.status, 201);
  assert.equal(b1.body.ball.seq, 1);

  // Late prediction for over 1 must be rejected
  const late = await api('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
  });
  assert.equal(late.status, 409);

  // Simulate remaining 5 balls of over 1 (total runs = 1+2+1+4+0+0 = 8 -> bucket "6-10")
  const runsPlan = [2, 1, 4, 0, 0];
  for (const r of runsPlan) {
    const res = await api('/api/matches/demo/simulate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ runs: r }),
    });
    assert.equal(res.status, 201);
  }

  // Verify leaderboard scoring: Fan 1 (6-10 exact) = 10 pts, Fan 2 (11+ adjacent) = 3 pts
  const lb = await api('/api/matches/demo/leaderboard');
  assert.equal(lb.status, 200);
  const f1Row = lb.body.leaderboard.find((r) => r.name === 'Fan One');
  const f2Row = lb.body.leaderboard.find((r) => r.name === 'Fan Two');
  assert.equal(f1Row.points, 10);
  assert.equal(f2Row.points, 3);
});

test('GET /api/matches/:id/balls?since=<seq> replays missed balls', async () => {
  const { status, body } = await api('/api/matches/demo/balls?since=3');
  assert.equal(status, 200);
  assert.deepEqual(
    body.balls.map((b) => b.seq),
    [4, 5, 6]
  );
});

test('WebSocket: 50 concurrent clients receive live ball < 1s + reconnect replay', async () => {
  const CLIENT_COUNT = 50;
  const sockets = [];
  const receivedByClient = new Array(CLIENT_COUNT).fill(false);

  // Connect 50 clients
  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=demo`);
        sockets.push(ws);
        ws.on('open', resolve);
        ws.on('error', reject);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'ball' && msg.seq === 7) {
            receivedByClient[idx] = true;
          }
        });
      })
    )
  );

  const t0 = Date.now();
  await api('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ runs: 6 }),
  });

  // Wait up to 1s for all 50 clients to receive seq 7
  const deadline = t0 + 1000;
  while (Date.now() < deadline && !receivedByClient.every(Boolean)) {
    await new Promise((r) => setTimeout(r, 15));
  }
  const elapsed = Date.now() - t0;

  for (const ws of sockets) ws.close();

  assert.equal(receivedByClient.every(Boolean), true, 'All 50 clients must receive seq 7');
  assert.ok(elapsed < 1000, `Expected fan-out < 1000ms, got ${elapsed}ms`);

  // Reconnect replay test: ask for since=4 -> must receive seq 5, 6, 7 in order
  const replayedSeqs = await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=demo&since=4`);
    const seqs = [];
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('Replay timed out'));
    }, 2000);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') seqs.push(msg.seq);
      if (msg.type === 'replay_done') {
        clearTimeout(timer);
        ws.close();
        resolve(seqs);
      }
    });
    ws.on('error', reject);
  });

  assert.deepEqual(replayedSeqs, [5, 6, 7]);
});

test('Chat: AI moderation blocks abuse (422) and enforces 5/10s rate limit (429)', async () => {
  // Abuse blocked with HTTP 422
  const abuse = await api('/api/matches/demo/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ text: 'shut up you asshole' }),
  });
  assert.equal(abuse.status, 422);

  // Send 5 clean messages as Fan Two -> all allowed
  for (let i = 1; i <= 5; i++) {
    const ok = await api('/api/matches/demo/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2Token}` },
      body: JSON.stringify({ text: `Go India! Cheer #${i}` }),
    });
    assert.equal(ok.status, 201);
  }

  // 6th message within 10s must be rate-limited with 429
  const limited = await api('/api/matches/demo/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fan2Token}` },
    body: JSON.stringify({ text: 'One more message' }),
  });
  assert.equal(limited.status, 429);
});

test('Ask the Match: grounded answer and refusal of off-topic question', async () => {
  const ans = await api('/api/matches/demo/ask', {
    method: 'POST',
    body: JSON.stringify({ question: 'Who is the top scorer?' }),
  });
  assert.equal(ans.status, 200);
  assert.ok(typeof ans.body.answer === 'string' && ans.body.answer.length > 5);

  const refuse = await api('/api/matches/demo/ask', {
    method: 'POST',
    body: JSON.stringify({ question: 'What is the weather forecast tomorrow?' }),
  });
  assert.equal(refuse.status, 200);
  assert.match(refuse.body.answer, /can't answer|stored ball-by-ball/i);
});
