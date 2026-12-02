const { Server } = require('socket.io');
const db = require('./db');
const events = require('./events');
const { verifyToken } = require('./middleware/auth');

const DEFAULT_ROOM = 'general';

function initSocket(httpServer) {
  const io = new Server(httpServer);
  const online = new Map(); // socket.id -> username

  // Handshake auth: client connects with io({ auth: { token } })
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication required'));
      socket.user = verifyToken(token);
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  const onlineList = () => [...new Set(online.values())];

  io.on('connection', (socket) => {
    const { username } = socket.user;
    online.set(socket.id, username);
    socket.join(DEFAULT_ROOM);
    socket.room = DEFAULT_ROOM;
    console.log(`[SOCKET] ${username} connected (${socket.id})`);

    // Send recent history to the newcomer, announce them to everyone
    socket.emit('history', db.messages.find((m) => m.room === DEFAULT_ROOM).slice(-50));
    io.emit('online_users', onlineList());
    socket.to(DEFAULT_ROOM).emit('system', `${username} joined`);

    socket.on('join_room', (room) => {
      room = String(room || '').trim().slice(0, 30);
      if (!room) return;
      socket.leave(socket.room);
      socket.to(socket.room).emit('system', `${username} left #${socket.room}`);
      socket.room = room;
      socket.join(room);
      socket.emit('joined_room', room);
      socket.emit('history', db.messages.find((m) => m.room === room).slice(-50));
      socket.to(room).emit('system', `${username} joined #${room}`);
    });

    socket.on('chat_message', (text) => {
      text = String(text || '').trim().slice(0, 500);
      if (!text) return;
      // username comes from the verified token, never from the client
      const msg = db.messages.insert({ room: socket.room, userId: socket.user.id, username, text });
      io.to(socket.room).emit('chat_message', msg);
      events.emit(events.NAMES.CHAT_MESSAGE, msg);
    });

    socket.on('typing', (isTyping) => {
      socket.to(socket.room).emit('typing', { username, isTyping: !!isTyping });
    });

    socket.on('disconnect', () => {
      online.delete(socket.id);
      io.emit('online_users', onlineList());
      io.to(socket.room).emit('system', `${username} left`);
      console.log(`[SOCKET] ${username} disconnected`);
    });
  });

  return io;
}

module.exports = initSocket;
