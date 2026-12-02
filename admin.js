const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('admin')); // RBAC: admins only

// GET /api/admin/users
router.get('/users', (req, res) => {
  const users = db.users.all().map(({ passwordHash, ...safe }) => safe);
  res.json({ count: users.length, users });
});

// GET /api/admin/stats
router.get('/stats', (req, res) => {
  res.json({
    users: db.users.all().length,
    notes: db.notes.all().length,
    messages: db.messages.all().length,
  });
});

module.exports = router;
