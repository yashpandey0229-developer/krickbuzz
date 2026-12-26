const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const config = require('./config');

let db = null;

function initDb(customPath) {
  if (db) return db;
  const dbPath = customPath || config.dbPath;
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      team_a TEXT NOT NULL,
      team_b TEXT NOT NULL,
      max_overs INTEGER NOT NULL DEFAULT 20,
      status TEXT NOT NULL DEFAULT 'live',
      venue TEXT NOT NULL DEFAULT 'Wankhede Stadium, Mumbai',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS balls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      innings INTEGER NOT NULL DEFAULT 1,
      over_num INTEGER NOT NULL,
      ball_num INTEGER NOT NULL,
      batter TEXT NOT NULL,
      bowler TEXT NOT NULL,
      runs INTEGER NOT NULL DEFAULT 0,
      extra_runs INTEGER NOT NULL DEFAULT 0,
      extra_type TEXT,
      is_wicket INTEGER NOT NULL DEFAULT 0,
      wicket_type TEXT,
      commentary TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (match_id, seq),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq);

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      over INTEGER NOT NULL,
      bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
      actual_runs INTEGER,
      actual_bucket TEXT,
      points_awarded INTEGER,
      scored_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (match_id, user_id, innings, over),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_predictions_lookup ON predictions (match_id, innings, over);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_chat_match ON chat_messages (match_id, id);

    CREATE TABLE IF NOT EXISTS innings_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      innings INTEGER NOT NULL,
      summary TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (match_id, innings),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(database) {
  // Seed admin account
  const existingAdmin = database
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(config.adminEmail);
  if (!existingAdmin) {
    const hash = bcrypt.hashSync(config.adminPassword, 10);
    database
      .prepare('INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)')
      .run(config.adminEmail, hash, 'Match Admin', 'admin');
  }

  // Seed demo fan account
  const existingFan = database
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(config.demoFanEmail);
  if (!existingFan) {
    const hash = bcrypt.hashSync(config.demoFanPassword, 10);
    database
      .prepare('INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)')
      .run(config.demoFanEmail, hash, 'Aarav Sharma', 'fan');
  }

  // Seed always-live demo match (required id = "demo")
  const existingDemo = database.prepare('SELECT id FROM matches WHERE id = ?').get('demo');
  if (!existingDemo) {
    database
      .prepare(
        'INSERT INTO matches (id, title, team_a, team_b, max_overs, status, venue) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        'demo',
        'IND vs AUS · T20 Live Thriller',
        'India',
        'Australia',
        20,
        'live',
        'Wankhede Stadium, Mumbai'
      );
  }
}

function getDb() {
  if (!db) {
    return initDb();
  }
  return db;
}

function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

function getMatch(matchId) {
  return getDb().prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
}

function getAllMatches() {
  return getDb().prepare('SELECT * FROM matches ORDER BY id ASC').all();
}

function getBalls(matchId, sinceSeq = 0) {
  return getDb()
    .prepare('SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC')
    .all(matchId, Number(sinceSeq) || 0);
}

function getAllBalls(matchId) {
  return getDb()
    .prepare('SELECT * FROM balls WHERE match_id = ? ORDER BY seq ASC')
    .all(matchId);
}

function getLastSeq(matchId) {
  const row = getDb()
    .prepare('SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = ?')
    .get(matchId);
  return row ? Number(row.max_seq) : 0;
}

function getLeaderboard(matchId) {
  return getDb()
    .prepare(
      `
      SELECT
        u.id AS userId,
        u.name AS name,
        COALESCE(SUM(CASE WHEN p.points_awarded IS NOT NULL THEN p.points_awarded ELSE 0 END), 0) AS points,
        SUM(CASE WHEN p.points_awarded = 10 THEN 1 ELSE 0 END) AS exactHits,
        SUM(CASE WHEN p.points_awarded = 3 THEN 1 ELSE 0 END) AS nearHits,
        COUNT(p.id) AS totalPredictions
      FROM predictions p
      JOIN users u ON u.id = p.user_id
      WHERE p.match_id = ?
      GROUP BY u.id, u.name
      ORDER BY points DESC, exactHits DESC, nearHits DESC, u.name ASC
      LIMIT 50
    `
    )
    .all(matchId);
}

function getRecentChat(matchId, limit = 50) {
  return getDb()
    .prepare(
      `
      SELECT id, match_id AS matchId, user_id AS userId, user_name AS userName, text, created_at AS createdAt
      FROM chat_messages
      WHERE match_id = ?
      ORDER BY id DESC
      LIMIT ?
    `
    )
    .all(matchId, limit)
    .reverse();
}

function getInningsSummaries(matchId) {
  return getDb()
    .prepare('SELECT * FROM innings_summaries WHERE match_id = ? ORDER BY innings ASC')
    .all(matchId)
    .map((r) => ({
      innings: r.innings,
      summary: r.summary,
      highlights: JSON.parse(r.highlights_json || '[]'),
      createdAt: r.created_at,
    }));
}

module.exports = {
  initDb,
  getDb,
  closeDb,
  getMatch,
  getAllMatches,
  getBalls,
  getAllBalls,
  getLastSeq,
  getLeaderboard,
  getRecentChat,
  getInningsSummaries,
};
