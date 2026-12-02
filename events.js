const EventEmitter = require('events');

class AppEvents extends EventEmitter {}
const events = new AppEvents();

// Event names used across the app
events.NAMES = {
  USER_SIGNED_UP: 'user:signedUp',
  USER_LOGGED_IN: 'user:loggedIn',
  LOGIN_FAILED: 'user:loginFailed',
  NOTE_CREATED: 'note:created',
  NOTE_UPDATED: 'note:updated',
  NOTE_DELETED: 'note:deleted',
  CHAT_MESSAGE: 'chat:message',
};

const stamp = () => new Date().toISOString();
const { NAMES } = events;

// Listeners: audit log for everything interesting that happens
events.on(NAMES.USER_SIGNED_UP, (u) => console.log(`[${stamp()}] [EVENT] signup: ${u.email} (${u.role})`));
events.on(NAMES.USER_LOGGED_IN, (u) => console.log(`[${stamp()}] [EVENT] login: ${u.email}`));
events.on(NAMES.LOGIN_FAILED, (email) => console.log(`[${stamp()}] [EVENT] failed login attempt: ${email}`));
events.on(NAMES.NOTE_CREATED, (n) => console.log(`[${stamp()}] [EVENT] note created: "${n.title}" by ${n.userId}`));
events.on(NAMES.NOTE_UPDATED, (n) => console.log(`[${stamp()}] [EVENT] note updated: ${n.id}`));
events.on(NAMES.NOTE_DELETED, (n) => console.log(`[${stamp()}] [EVENT] note deleted: ${n.id}`));
events.on(NAMES.CHAT_MESSAGE, (m) => console.log(`[${stamp()}] [EVENT] chat #${m.room} ${m.username}: ${m.text}`));

module.exports = events;
