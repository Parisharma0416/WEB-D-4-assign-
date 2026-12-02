const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const events = require('../events');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

// POST /api/auth/signup
router.post('/signup', async (req, res, next) => {
  try {
    const { username, email, password } = req.body || {};
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'username, email and password are required' });
    }
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Invalid email address' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const normalizedEmail = email.toLowerCase();
    if (db.users.findOne((u) => u.email === normalizedEmail)) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    if (db.users.findOne((u) => u.username.toLowerCase() === username.toLowerCase())) {
      return res.status(409).json({ error: 'Username already taken' });
    }

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    // Roles are never taken from the request body (prevents self-promotion)
    const role = normalizedEmail === config.adminEmail ? 'admin' : 'user';
    const user = db.users.insert({ username, email: normalizedEmail, passwordHash, role });

    events.emit(events.NAMES.USER_SIGNED_UP, user);
    res.status(201).json({
      message: 'Signup successful',
      user: { id: user.id, username: user.username, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'email and password are required' });

    const user = db.users.findOne((u) => u.email === String(email).toLowerCase());
    // Same message for "no such user" and "wrong password" so accounts can't be enumerated
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) {
      events.emit(events.NAMES.LOGIN_FAILED, email);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    events.emit(events.NAMES.USER_LOGGED_IN, user);
    res.json({
      message: 'Login successful',
      token: signToken(user),
      user: { id: user.id, username: user.username, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me  (protected)
router.get('/me', authenticate, (req, res) => res.json({ user: req.user }));

module.exports = router;
