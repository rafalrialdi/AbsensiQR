const { Server } = require('socket.io');
const { verifyAccessToken } = require('../utils/tokens');
const pool = require('../config/database');
const { setupChatHandler } = require('./chatHandler');

function setupSocket(httpServer, corsOrigin) {
  const rawAppUrl = process.env.APP_URL;
  const resolvedOrigin =
    corsOrigin ??
    (rawAppUrl?.includes(',')
      ? rawAppUrl.split(',').map((u) => u.trim().replace(/\/+$/, '')).filter(Boolean)
      : rawAppUrl?.trim().replace(/\/+$/, ''));

  const io = new Server(httpServer, {
    cors: {
      origin: resolvedOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Authentication middleware for Socket.IO
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];

      if (!token) {
        return next(new Error('Silakan login terlebih dahulu'));
      }

      const decoded = verifyAccessToken(token);

      // Verify token_version
      const [users] = await pool.query(
        'SELECT id, nama, role, aktif, token_version FROM users WHERE id = ?',
        [decoded.id]
      );

      if (users.length === 0 || !users[0].aktif) {
        return next(new Error('Akun tidak valid'));
      }

      if (users[0].token_version !== decoded.token_version) {
        return next(new Error('Sesi telah berakhir'));
      }

      socket.user = {
        id: users[0].id,
        nama: users[0].nama,
        role: users[0].role,
      };

      return next();
    } catch (error) {
      if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
        return next(new Error('Token tidak valid'));
      }
      console.error('Socket auth error:', error);
      return next(new Error('Gagal memverifikasi sesi'));
    }
  });

  io.on('connection', async (socket) => {
    const { user } = socket;

    // Limit concurrent sockets per user (max 5) to prevent connection flooding
    try {
      const existingSockets = await io.in(`user:${user.id}`).fetchSockets();
      if (existingSockets.length >= 5) {
        existingSockets[0].disconnect(true);
      }
    } catch {
      // Ignore fetchSockets error on disconnect race
    }

    console.log(`Socket connected: ${user.nama} (${user.role}) [${socket.id}]`);

    // Join personal room
    socket.join(`user:${user.id}`);

    // Admin joins admin room
    if (user.role === 'admin') {
      socket.join('admins');
    }

    // Setup chat handlers
    setupChatHandler(io, socket);

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${user.nama} [${socket.id}]`);
    });
  });

  return io;
}

module.exports = { setupSocket };
