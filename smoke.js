// End-to-end smoke test: boots the server on a temp DB and exercises every module.
// Run with: npm test
const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'secure-connect-'));
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';
process.env.ADMIN_EMAIL = 'admin@test.com';
process.env.BCRYPT_ROUNDS = '4';

const app = require('../src/app');
const initSocket = require('../src/socket');
const { io: ioClient } = require('socket.io-client');

const server = http.createServer(app);
initSocket(server);

let base;
const call = async (p, method = 'GET', body, token) => {
  const res = await fetch(base + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};
const ok = (name) => console.log('  ✓ ' + name);

(async () => {
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;

  console.log('\nAuth');
  let r = await call('/api/auth/signup', 'POST', { username: 'alice', email: 'alice@test.com', password: 'password123' });
  assert.equal(r.status, 201); assert.equal(r.body.user.role, 'user'); assert.ok(!r.body.user.passwordHash); ok('signup');
  r = await call('/api/auth/signup', 'POST', { username: 'alice2', email: 'alice@test.com', password: 'password123' });
  assert.equal(r.status, 409); ok('duplicate email rejected');
  r = await call('/api/auth/signup', 'POST', { username: 'x', email: 'x@test.com', password: 'short' });
  assert.equal(r.status, 400); ok('weak password rejected');
  r = await call('/api/auth/signup', 'POST', { username: 'mallory', email: 'mallory@test.com', password: 'password123', role: 'admin' });
  assert.equal(r.body.user.role, 'user'); ok('cannot self-assign admin role');
  await call('/api/auth/signup', 'POST', { username: 'boss', email: 'admin@test.com', password: 'password123' });

  const hash = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'users.json')))[0].passwordHash;
  assert.ok(hash.startsWith('$2')); ok('password stored as bcrypt hash');

  r = await call('/api/auth/login', 'POST', { email: 'alice@test.com', password: 'wrongpass1' });
  assert.equal(r.status, 401); ok('wrong password -> 401');
  r = await call('/api/auth/login', 'POST', { email: 'alice@test.com', password: 'password123' });
  assert.equal(r.status, 200); assert.ok(r.body.token);
  const alice = r.body.token; ok('login returns JWT');
  const bob = (await (async () => {
    await call('/api/auth/signup', 'POST', { username: 'bob', email: 'bob@test.com', password: 'password123' });
    return (await call('/api/auth/login', 'POST', { email: 'bob@test.com', password: 'password123' })).body.token;
  })());
  const admin = (await call('/api/auth/login', 'POST', { email: 'admin@test.com', password: 'password123' })).body.token;

  console.log('\nProtected routes + RBAC');
  r = await call('/api/notes'); assert.equal(r.status, 401); ok('notes blocked without token');
  r = await call('/api/notes', 'GET', null, 'garbage'); assert.equal(r.status, 401); ok('notes blocked with invalid token');
  r = await call('/api/auth/me', 'GET', null, alice); assert.equal(r.body.user.username, 'alice'); ok('/me works with token');
  r = await call('/api/admin/users', 'GET', null, alice); assert.equal(r.status, 403); ok('user -> admin route = 403');
  r = await call('/api/admin/users', 'GET', null, admin); assert.equal(r.status, 200);
  assert.ok(r.body.users.every((u) => !u.passwordHash)); ok('admin can list users (no hashes leaked)');

  console.log('\nNotes CRUD');
  r = await call('/api/notes', 'POST', { title: 'Todo', content: 'Finish lab' }, alice);
  assert.equal(r.status, 201); const id = r.body.id; ok('create');
  r = await call('/api/notes', 'GET', null, alice); assert.equal(r.body.count, 1); ok('list own notes');
  r = await call('/api/notes/' + id, 'PUT', { content: 'Finished!' }, alice); assert.equal(r.body.content, 'Finished!'); ok('update');
  r = await call('/api/notes/' + id, 'GET', null, bob); assert.equal(r.status, 403); ok("other user can't read my note");
  r = await call('/api/notes', 'GET', null, bob); assert.equal(r.body.count, 0); ok("other user's list is empty");
  r = await call('/api/notes/' + id, 'GET', null, admin); assert.equal(r.status, 200); ok('admin can read any note');
  r = await call('/api/notes/' + id, 'DELETE', null, alice); assert.equal(r.status, 200);
  r = await call('/api/notes/' + id, 'GET', null, alice); assert.equal(r.status, 404); ok('delete');

  console.log('\nSocket.IO chat');
  await new Promise((resolve, reject) => {
    const c = ioClient(base, { auth: {} });
    c.on('connect_error', (e) => { assert.equal(e.message, 'Authentication required'); c.close(); ok('socket rejected without token'); resolve(); });
    c.on('connect', () => reject(new Error('unauthenticated socket connected')));
  });

  const a = ioClient(base, { auth: { token: alice } });
  const b = ioClient(base, { auth: { token: bob } });
  await Promise.all([new Promise((res) => a.on('connect', res)), new Promise((res) => b.on('connect', res))]);
  ok('authenticated sockets connect');

  const got = new Promise((res) => b.on('chat_message', res));
  a.emit('chat_message', 'hello bob');
  const msg = await got;
  assert.equal(msg.text, 'hello bob'); assert.equal(msg.username, 'alice'); ok('message broadcast; username from token');

  b.emit('join_room', 'private');
  await new Promise((res) => b.on('joined_room', res));
  let leaked = false;
  a.on('chat_message', (m) => { if (m.text === 'secret') leaked = true; });
  b.emit('chat_message', 'secret');
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(leaked, false); ok('rooms isolate messages');

  a.close(); b.close(); server.close();
  console.log('\nAll checks passed ✔\n');
  process.exit(0);
})().catch((e) => { console.error('\nFAILED:', e); process.exit(1); });
