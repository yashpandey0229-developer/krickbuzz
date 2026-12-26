const express = require('express');
const { getDb } = require('../db');
const { hashPassword, verifyPassword, signToken, sanitizeUser, requireAuth } = require('../auth');

const router = express.Router();

// POST /api/auth/signup { email, password, name }
router.post('/signup', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const name = String(req.body?.name || '').trim();

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  if (!name || name.length < 2) {
    return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = hashPassword(password);
  // Security: Always assign 'fan' role on public signup (never trust client role)
  const result = db
    .prepare('INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)')
    .run(email, passwordHash, name, 'fan');

  const user = db
    .prepare('SELECT id, email, name, role FROM users WHERE id = ?')
    .get(result.lastInsertRowid);

  const token = signToken(user);
  return res.status(201).json({ token, user: sanitizeUser(user) });
});

// POST /api/auth/login { email, password }
router.post('/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, email, name, role, password_hash FROM users WHERE email = ?')
    .get(email);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = signToken(user);
  return res.json({ token, user: sanitizeUser(user) });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: sanitizeUser(req.user) });
});

module.exports = router;
