const express = require('express');
const db = require('../db');
const events = require('../events');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate); // every notes route is protected

// Users can only touch their own notes; admins can access any note
const canAccess = (note, user) => note.userId === user.id || user.role === 'admin';

function loadNote(req, res, next) {
  const note = db.notes.findOne((n) => n.id === req.params.id);
  if (!note) return res.status(404).json({ error: 'Note not found' });
  if (!canAccess(note, req.user)) return res.status(403).json({ error: 'Forbidden: not your note' });
  req.note = note;
  next();
}

// GET /api/notes - own notes (admin sees all)
router.get('/', (req, res) => {
  const notes = req.user.role === 'admin' ? db.notes.all() : db.notes.find((n) => n.userId === req.user.id);
  res.json({ count: notes.length, notes });
});

// POST /api/notes
router.post('/', (req, res) => {
  const { title, content } = req.body || {};
  if (!title || !content) return res.status(400).json({ error: 'title and content are required' });
  const note = db.notes.insert({ userId: req.user.id, title, content });
  events.emit(events.NAMES.NOTE_CREATED, note);
  res.status(201).json(note);
});

// GET /api/notes/:id
router.get('/:id', loadNote, (req, res) => res.json(req.note));

// PUT /api/notes/:id
router.put('/:id', loadNote, (req, res) => {
  const { title, content } = req.body || {};
  if (!title && !content) return res.status(400).json({ error: 'Provide title and/or content to update' });
  const changes = {};
  if (title) changes.title = title;
  if (content) changes.content = content;
  const note = db.notes.update(req.note.id, changes);
  events.emit(events.NAMES.NOTE_UPDATED, note);
  res.json(note);
});

// DELETE /api/notes/:id
router.delete('/:id', loadNote, (req, res) => {
  db.notes.remove(req.note.id);
  events.emit(events.NAMES.NOTE_DELETED, req.note);
  res.json({ message: 'Note deleted' });
});

module.exports = router;
