const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const multer = require('multer');
const authenticate = require('./middleware/authenticate');
const adminOnly = require('./middleware/adminOnly');
const { generalLimiter } = require('./middleware/rateLimiter');
const { setupSocket } = require('./sockets');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

const rawAppUrl = process.env.APP_URL;
const corsOrigin = rawAppUrl?.includes(',')
  ? rawAppUrl.split(',').map((u) => u.trim().replace(/\/+$/, '')).filter(Boolean)
  : rawAppUrl?.trim().replace(/\/+$/, '');

// Setup Socket.IO
const io = setupSocket(server, corsOrigin);

// Make io accessible in controllers
app.set('io', io);

// Security & parsing middleware
app.use(helmet());
app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(generalLimiter);

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/me', require('./routes/profileRoutes'));
app.use('/api/attendance', require('./routes/attendanceRoutes'));
app.use('/api/chat', require('./routes/chatRoutes'));

// Admin routes (authenticate + adminOnly dijalankan sekali di level prefix)
app.use('/api/admin', authenticate, adminOnly);
app.use('/api/admin/users', require('./routes/admin/userRoutes'));
app.use('/api/admin/users', require('./routes/admin/exceptionRoutes'));
app.use('/api/admin/shifts', require('./routes/admin/shiftRoutes'));
app.use('/api/admin/locations', require('./routes/admin/locationRoutes'));
app.use('/api/admin', require('./routes/admin/holidayRoutes'));
app.use('/api/admin', require('./routes/admin/settingsRoutes'));
app.use('/api/admin/session', require('./routes/admin/sessionRoutes'));
app.use('/api/admin', require('./routes/admin/dashboardRoutes'));
app.use('/api/admin', require('./routes/admin/manualAttendanceRoutes'));
app.use('/api/admin', require('./routes/admin/rekapRoutes'));
app.use('/api/admin', require('./routes/admin/chatRoutes'));
app.use('/api/admin', require('./routes/admin/auditRoutes'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ status: 'error', message: 'Endpoint tidak ditemukan' });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error('Unhandled error:', err);

  // Multer errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        status: 'error',
        message: 'Ukuran file melebihi batas yang diizinkan',
      });
    }
    return res.status(400).json({
      status: 'error',
      message: 'Gagal memproses file unggahan',
    });
  }

  // Invalid JSON body
  if (err.type === 'entity.parse.failed' || err.status === 400) {
    return res.status(400).json({
      status: 'error',
      message: 'Format permintaan tidak valid',
    });
  }

  if (err.statusCode === 400 || (err.message && (err.message.includes('Hanya file') || err.message.includes('Jenis file tidak diizinkan')))) {
    return res.status(400).json({ status: 'error', message: err.message });
  }

  return res.status(500).json({
    status: 'error',
    message: 'Terjadi kesalahan pada server',
  });
});

// Start server
const PORT = process.env.PORT;
server.listen(PORT, () => {
  console.log(`\n🚀 Server running on port ${PORT}\n`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `\n❌ Port ${PORT} sudah dipakai proses lain.` +
        `\n   Kemungkinan ada instance backend lain yang masih berjalan.` +
        `\n   Cek dengan: netstat -ano | findstr :${PORT}` +
        `\n   Hentikan proses tersebut (taskkill /PID <pid> /F), lalu jalankan ulang server.\n`
    );
    process.exit(1);
    return;
  }
  console.error('❌ Server gagal berjalan:', err);
  process.exit(1);
});
