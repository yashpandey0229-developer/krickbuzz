const { WebSocketServer, WebSocket } = require('ws');
const { getBalls } = require('./db');

// matchId -> Set of client state objects { ws, matchId, replaying, pending, lastSentSeq, isAlive }
const rooms = new Map();
let wss = null;
let heartbeatTimer = null;

function serializeBall(ball) {
  return {
    type: 'ball',
    matchId: ball.match_id,
    seq: Number(ball.seq),
    innings: ball.innings,
    overNum: ball.over_num,
    ballNum: ball.ball_num,
    overLabel: `${ball.over_num - 1}.${ball.ball_num}`,
    batter: ball.batter,
    bowler: ball.bowler,
    runs: Number(ball.runs || 0),
    extraRuns: Number(ball.extra_runs || 0),
    extraType: ball.extra_type || null,
    isWicket: Boolean(ball.is_wicket),
    wicketType: ball.wicket_type || null,
    commentary: ball.commentary || null,
    createdAt: ball.created_at,
  };
}

function getRoom(matchId) {
  if (!rooms.has(matchId)) {
    rooms.set(matchId, new Set());
  }
  return rooms.get(matchId);
}

function safeSend(ws, data) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(typeof data === 'string' ? data : JSON.stringify(data));
  }
}

function attachWebSocketServer(server) {
  wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, url);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws, _req, url) => {
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceParam = url.searchParams.get('since');
    const sinceSeq = sinceParam !== null && !Number.isNaN(Number(sinceParam))
      ? Math.max(0, parseInt(sinceParam, 10))
      : null;

    const client = {
      ws,
      matchId,
      replaying: true,
      pending: [],
      lastSentSeq: sinceSeq !== null ? sinceSeq : 0,
      isAlive: true,
    };

    const room = getRoom(matchId);
    room.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ping') {
          safeSend(ws, { type: 'pong', ts: Date.now() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      room.delete(client);
      if (room.size === 0) rooms.delete(matchId);
    });

    ws.on('error', () => {
      room.delete(client);
    });

    // Replay missed balls strictly in order BEFORE switching to live messages
    if (sinceSeq !== null) {
      const missed = getBalls(matchId, sinceSeq);
      for (const ball of missed) {
        const payload = serializeBall(ball);
        safeSend(ws, payload);
        if (payload.seq > client.lastSentSeq) {
          client.lastSentSeq = payload.seq;
        }
      }
      safeSend(ws, {
        type: 'replay_done',
        matchId,
        since: sinceSeq,
        replayedCount: missed.length,
        lastSeq: client.lastSentSeq,
      });
    }

    // Drain any live events buffered during replay, deduplicating by seq
    for (const item of client.pending) {
      if (item.type === 'ball') {
        if (item.seq > client.lastSentSeq) {
          safeSend(ws, item);
          client.lastSentSeq = item.seq;
        }
      } else {
        safeSend(ws, item);
      }
    }
    client.pending = [];
    client.replaying = false;
  });

  // Heartbeat to drop dead TCP connections cleanly
  heartbeatTimer = setInterval(() => {
    for (const room of rooms.values()) {
      for (const client of room) {
        if (!client.isAlive) {
          room.delete(client);
          try {
            client.ws.terminate();
          } catch {
            // ignore
          }
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          // ignore
        }
      }
    }
  }, 30000);

  return wss;
}

function broadcast(matchId, payload) {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) return;

  // Pre-serialize once for fast fan-out to 50+ (or thousands) of clients
  const serialized = JSON.stringify(payload);
  for (const client of room) {
    if (client.replaying) {
      client.pending.push(payload);
      continue;
    }
    if (payload.type === 'ball') {
      if (payload.seq > client.lastSentSeq) {
        safeSend(client.ws, serialized);
        client.lastSentSeq = payload.seq;
      }
    } else {
      safeSend(client.ws, serialized);
    }
  }
}

function broadcastBall(ball) {
  broadcast(ball.match_id, serializeBall(ball));
}

function getClientCount(matchId) {
  if (matchId) {
    return rooms.get(matchId)?.size || 0;
  }
  let total = 0;
  for (const room of rooms.values()) total += room.size;
  return total;
}

function closeWebSocketServer() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (wss) {
    for (const room of rooms.values()) {
      for (const client of room) {
        try {
          client.ws.close();
        } catch {
          // ignore
        }
      }
    }
    rooms.clear();
    wss.close();
    wss = null;
  }
}

module.exports = {
  attachWebSocketServer,
  broadcast,
  broadcastBall,
  serializeBall,
  getClientCount,
  closeWebSocketServer,
};
