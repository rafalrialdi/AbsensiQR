const path = require('path');
const pool = require('../config/database');
const { getSignedUrl } = require('../utils/storage');
const {
  ALLOWED_ATTACHMENT_TYPES,
  ALLOWED_ATTACHMENT_EXTENSIONS,
  sanitizeFilename,
  getMimeFromExt,
} = require('../utils/fileValidation');
const { markUploadAttached } = require('../utils/pendingUploads');

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const rateBuckets = new Map();

function checkSocketRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    bucket = { count: 0, windowStart: now };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  return bucket.count <= maxRequests;
}

setInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets.entries()) {
    if (now - b.windowStart > 120000) rateBuckets.delete(k);
  }
}, 60000).unref();

function sanitizeAttachmentMetadata(lampiran, lampiranNama, lampiranTipe, lampiranUkuran) {
  if (!lampiran) {
    return { valid: true, nama: null, tipe: null, ukuran: null };
  }
  const pathExt = path.extname(lampiran).toLowerCase();
  if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(pathExt)) {
    return { valid: false, error: 'Ekstensi lampiran tidak diizinkan' };
  }
  const safeNama = sanitizeFilename(lampiranNama || `lampiran${pathExt}`, pathExt);
  const expectedMime = getMimeFromExt(pathExt);
  const safeTipe =
    typeof lampiranTipe === 'string' && ALLOWED_ATTACHMENT_TYPES.includes(lampiranTipe)
      ? lampiranTipe
      : expectedMime;
  const parsedSize = lampiranUkuran != null ? Number(lampiranUkuran) : null;
  const safeSize =
    parsedSize !== null && Number.isInteger(parsedSize) && parsedSize >= 0 && parsedSize <= MAX_ATTACHMENT_BYTES
      ? parsedSize
      : null;
  return { valid: true, nama: safeNama, tipe: safeTipe, ukuran: safeSize };
}

/**
 * Validasi kepemilikan path lampiran agar user tidak bisa menyuntikkan
 * path file privat milik orang lain (mis. foto-absen / foto-profil).
 */
function isValidChatAttachmentPath(lampiran, user) {
  if (!lampiran) return true;
  if (typeof lampiran !== 'string' || lampiran.includes('..')) return false;
  if (user.role === 'admin') {
    return lampiran.startsWith('chat/');
  }
  return lampiran.startsWith(`chat/${user.id}/`);
}

async function getOrCreateConversationId(userId) {
  await pool.query(
    'INSERT IGNORE INTO conversations (user_id) VALUES (?)',
    [userId]
  );
  const [convs] = await pool.query(
    'SELECT id FROM conversations WHERE user_id = ? LIMIT 1',
    [userId]
  );
  return convs[0].id;
}

function setupChatHandler(io, socket) {
  const user = socket.user;

  /**
   * message:send - Client sends a message
   */
  socket.on('message:send', async (data, callback) => {
    try {
      if (!checkSocketRateLimit(`msg:${user.id}`, 20, 60000)) {
        return callback?.({ error: 'Terlalu banyak pesan, coba lagi sebentar' });
      }

      const payload = data || {};
      const { isi, client_id, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran } = payload;

      if (!client_id || typeof client_id !== 'string' || client_id.length > 36) {
        return callback?.({ error: 'client_id tidak valid' });
      }

      if (!isi && !lampiran) {
        return callback?.({ error: 'Pesan atau lampiran diperlukan' });
      }

      if (!isValidChatAttachmentPath(lampiran, user)) {
        return callback?.({ error: 'Path lampiran tidak valid' });
      }

      const meta = sanitizeAttachmentMetadata(lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran);
      if (!meta.valid) {
        return callback?.({ error: meta.error });
      }

      // Sanitize text (anti XSS)
      const sanitizedIsi = isi
        ? String(isi).substring(0, 2000).replace(/</g, '&lt;').replace(/>/g, '&gt;')
        : null;

      let conversationId;

      if (user.role === 'user') {
        conversationId = await getOrCreateConversationId(user.id);
      } else {
        conversationId = Number.parseInt(payload.conversation_id, 10);
        if (!Number.isInteger(conversationId) || conversationId < 1) {
          return callback?.({ error: 'conversation_id diperlukan untuk admin' });
        }
      }

      // Anti-duplicate: check if client_id already exists
      const [existing] = await pool.query(
        'SELECT id, dibuat_pada FROM messages WHERE conversation_id = ? AND client_id = ?',
        [conversationId, client_id]
      );

      if (existing.length > 0) {
        return callback?.({
          success: true,
          id: existing[0].id,
          client_id,
          dibuat_pada: existing[0].dibuat_pada,
        });
      }

      const [result] = await pool.query(
        `INSERT INTO messages (conversation_id, pengirim_id, pengirim_role, isi, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran, client_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          conversationId,
          user.id,
          user.role,
          sanitizedIsi,
          lampiran || null,
          meta.nama,
          meta.tipe,
          meta.ukuran,
          client_id,
        ]
      );
      if (lampiran) markUploadAttached(lampiran);

      const messageId = result.insertId;

      await pool.query(
        'UPDATE conversations SET terakhir_pesan_pada = NOW() WHERE id = ?',
        [conversationId]
      );

      const [msgs] = await pool.query(
        'SELECT id, conversation_id, pengirim_id, pengirim_role, isi, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran, client_id, dibuat_pada FROM messages WHERE id = ?',
        [messageId]
      );
      const msg = msgs[0];

      const signedLampiran = msg.lampiran ? await getSignedUrl(msg.lampiran) : null;

      callback?.({
        success: true,
        id: msg.id,
        client_id,
        dibuat_pada: msg.dibuat_pada,
        lampiran: signedLampiran,
      });

      const [conv] = await pool.query(
        'SELECT user_id FROM conversations WHERE id = ?',
        [conversationId]
      );
      if (conv.length === 0) return;
      const convUserId = conv[0].user_id;

      if (user.role === 'user') {
        const adminPayload = {
          id: msg.id,
          conversation_id: msg.conversation_id,
          pengirim_id: msg.pengirim_id,
          pengirim_role: msg.pengirim_role,
          pengirim_nama: user.nama,
          isi: msg.isi,
          lampiran: signedLampiran,
          lampiran_path: msg.lampiran,
          lampiran_nama: msg.lampiran_nama,
          lampiran_tipe: msg.lampiran_tipe,
          lampiran_ukuran: msg.lampiran_ukuran,
          client_id: msg.client_id,
          dibuat_pada: msg.dibuat_pada,
        };
        io.to('admins').emit('message:new', adminPayload);

        // Sync other open tabs of the same user
        socket.to(`user:${user.id}`).emit('message:new', {
          id: msg.id,
          conversation_id: msg.conversation_id,
          pengirim_role: 'user',
          pengirim_nama: user.nama,
          isi: msg.isi,
          lampiran: signedLampiran,
          lampiran_nama: msg.lampiran_nama,
          lampiran_tipe: msg.lampiran_tipe,
          lampiran_ukuran: msg.lampiran_ukuran,
          client_id: msg.client_id,
          dibuat_pada: msg.dibuat_pada,
        });

        const [unread] = await pool.query(
          `SELECT COUNT(*) as count FROM messages m
           JOIN conversations c ON m.conversation_id = c.id
           WHERE m.pengirim_role = 'user' AND m.dibaca_pada IS NULL`
        );
        io.to('admins').emit('unread:update', { unread: unread[0].count });
      } else {
        const [settings] = await pool.query(
          "SELECT kunci, nilai FROM settings WHERE kunci IN ('nama_admin_chat', 'foto_admin_chat')"
        );
        const settingsMap = {};
        settings.forEach((s) => { settingsMap[s.kunci] = s.nilai; });
        const fotoAdminChatUrl = settingsMap.foto_admin_chat
          ? await getSignedUrl(settingsMap.foto_admin_chat)
          : null;

        io.to(`user:${convUserId}`).emit('message:new', {
          id: msg.id,
          conversation_id: msg.conversation_id,
          pengirim_role: 'admin',
          pengirim_nama: settingsMap.nama_admin_chat || 'Admin AbsensiQR',
          pengirim_foto: fotoAdminChatUrl,
          isi: msg.isi,
          lampiran: signedLampiran,
          lampiran_nama: msg.lampiran_nama,
          lampiran_tipe: msg.lampiran_tipe,
          lampiran_ukuran: msg.lampiran_ukuran,
          client_id: msg.client_id,
          dibuat_pada: msg.dibuat_pada,
        });

        socket.to('admins').emit('message:new', {
          id: msg.id,
          conversation_id: msg.conversation_id,
          pengirim_id: msg.pengirim_id,
          pengirim_role: msg.pengirim_role,
          pengirim_nama: user.nama,
          isi: msg.isi,
          lampiran: signedLampiran,
          lampiran_path: msg.lampiran,
          lampiran_nama: msg.lampiran_nama,
          lampiran_tipe: msg.lampiran_tipe,
          lampiran_ukuran: msg.lampiran_ukuran,
          client_id: msg.client_id,
          dibuat_pada: msg.dibuat_pada,
        });

        const [userUnread] = await pool.query(
          `SELECT COUNT(*) as count FROM messages m
           JOIN conversations c ON m.conversation_id = c.id
           WHERE c.user_id = ? AND m.pengirim_role = 'admin' AND m.dibaca_pada IS NULL`,
          [convUserId]
        );
        io.to(`user:${convUserId}`).emit('unread:update', { unread: userUnread[0].count });
      }
    } catch (error) {
      console.error('message:send error:', error);
      callback?.({ error: 'Gagal mengirim pesan' });
    }
  });

  /**
   * message:read - Mark messages as read
   */
  socket.on('message:read', async (data) => {
    try {
      if (!checkSocketRateLimit(`read:${user.id}`, 30, 60000)) return;
      const payload = data || {};
      let conversationId;

      if (user.role === 'user') {
        // Never trust client conversation_id for regular users (prevent IDOR)
        const [convs] = await pool.query(
          'SELECT id FROM conversations WHERE user_id = ? LIMIT 1',
          [user.id]
        );
        if (convs.length === 0) return;
        conversationId = convs[0].id;
      } else {
        conversationId = Number.parseInt(payload.conversation_id, 10);
        if (!Number.isInteger(conversationId) || conversationId < 1) return;
      }

      const readRole = user.role === 'user' ? 'admin' : 'user';

      await pool.query(
        `UPDATE messages SET dibaca_pada = NOW()
         WHERE conversation_id = ? AND pengirim_role = ? AND dibaca_pada IS NULL`,
        [conversationId, readRole]
      );

      if (user.role === 'user') {
        io.to(`user:${user.id}`).emit('unread:update', { unread: 0 });
      } else {
        const [convRows] = await pool.query(
          'SELECT user_id FROM conversations WHERE id = ?',
          [conversationId]
        );
        if (convRows.length > 0) {
          io.to(`user:${convRows[0].user_id}`).emit('messages:read', { conversation_id: conversationId });
        }
        const [unread] = await pool.query(
          `SELECT COUNT(*) as count FROM messages m
           JOIN conversations c ON m.conversation_id = c.id
           WHERE m.pengirim_role = 'user' AND m.dibaca_pada IS NULL`
        );
        io.to('admins').emit('unread:update', { unread: unread[0].count });
      }
    } catch (error) {
      console.error('message:read error:', error);
    }
  });

  /**
   * user:message:send - Kirim pesan dari HALAMAN USER (bukan panel admin).
   */
  socket.on('user:message:send', async (data, callback) => {
    try {
      if (!checkSocketRateLimit(`msg:${user.id}`, 20, 60000)) {
        return callback?.({ error: 'Terlalu banyak pesan, coba lagi sebentar' });
      }

      const payload = data || {};
      const { isi, client_id, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran } = payload;

      if (!client_id || typeof client_id !== 'string' || client_id.length > 36) {
        return callback?.({ error: 'client_id tidak valid' });
      }

      if (!isi && !lampiran) {
        return callback?.({ error: 'Pesan atau lampiran diperlukan' });
      }

      if (!isValidChatAttachmentPath(lampiran, user)) {
        return callback?.({ error: 'Path lampiran tidak valid' });
      }

      const meta = sanitizeAttachmentMetadata(lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran);
      if (!meta.valid) {
        return callback?.({ error: meta.error });
      }

      const sanitizedIsi = isi
        ? String(isi).substring(0, 2000).replace(/</g, '&lt;').replace(/>/g, '&gt;')
        : null;

      const conversationId = await getOrCreateConversationId(user.id);

      const [existing] = await pool.query(
        'SELECT id, dibuat_pada FROM messages WHERE conversation_id = ? AND client_id = ?',
        [conversationId, client_id]
      );
      if (existing.length > 0) {
        return callback?.({
          success: true,
          id: existing[0].id,
          client_id,
          conversation_id: conversationId,
          dibuat_pada: existing[0].dibuat_pada,
        });
      }

      const [result] = await pool.query(
        `INSERT INTO messages
         (conversation_id, pengirim_id, pengirim_role, isi, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran, client_id)
         VALUES (?, ?, 'user', ?, ?, ?, ?, ?, ?)`,
        [
          conversationId,
          user.id,
          sanitizedIsi,
          lampiran || null,
          meta.nama,
          meta.tipe,
          meta.ukuran,
          client_id,
        ]
      );
      if (lampiran) markUploadAttached(lampiran);

      const messageId = result.insertId;

      await pool.query('UPDATE conversations SET terakhir_pesan_pada = NOW() WHERE id = ?', [
        conversationId,
      ]);

      const [msgs] = await pool.query(
        'SELECT id, conversation_id, isi, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran, client_id, dibuat_pada FROM messages WHERE id = ?',
        [messageId]
      );
      const msg = msgs[0];
      const signedLampiran = msg.lampiran ? await getSignedUrl(msg.lampiran) : null;

      callback?.({
        success: true,
        id: msg.id,
        client_id,
        conversation_id: conversationId,
        dibuat_pada: msg.dibuat_pada,
        lampiran: signedLampiran,
      });

      io.to('admins').emit('message:new', {
        id: msg.id,
        conversation_id: msg.conversation_id,
        pengirim_role: 'user',
        pengirim_nama: user.nama,
        isi: msg.isi,
        lampiran: signedLampiran,
        lampiran_path: msg.lampiran,
        lampiran_nama: msg.lampiran_nama,
        lampiran_tipe: msg.lampiran_tipe,
        lampiran_ukuran: msg.lampiran_ukuran,
        client_id: msg.client_id,
        dibuat_pada: msg.dibuat_pada,
      });

      const [unread] = await pool.query(
        `SELECT COUNT(*) as count FROM messages m
         JOIN conversations c ON m.conversation_id = c.id
         WHERE m.pengirim_role = 'user' AND m.dibaca_pada IS NULL`
      );
      io.to('admins').emit('unread:update', { unread: unread[0].count });
    } catch (error) {
      console.error('user:message:send error:', error);
      callback?.({ error: 'Gagal mengirim pesan' });
    }
  });

  /**
   * user:message:read - Tandai balasan admin sudah dibaca dari halaman user.
   */
  socket.on('user:message:read', async () => {
    try {
      if (!checkSocketRateLimit(`read:${user.id}`, 30, 60000)) return;
      const [convs] = await pool.query('SELECT id FROM conversations WHERE user_id = ?', [user.id]);
      if (convs.length === 0) return;
      const conversationId = convs[0].id;

      await pool.query(
        `UPDATE messages SET dibaca_pada = NOW()
         WHERE conversation_id = ? AND pengirim_role = 'admin' AND dibaca_pada IS NULL`,
        [conversationId]
      );

      io.to(`user:${user.id}`).emit('unread:update', { unread: 0 });
    } catch (error) {
      console.error('user:message:read error:', error);
    }
  });

  /**
   * typing - Typing indicator (guarded against malformed payloads & IDOR)
   */
  socket.on('typing', async (data) => {
    try {
      if (!checkSocketRateLimit(`typing:${user.id}`, 1, 2000)) return;
      const payload = data || {};

      if (user.role === 'user') {
        let convId = socket.data?.conversationId;
        if (!convId) {
          const [convs] = await pool.query(
            'SELECT id FROM conversations WHERE user_id = ? LIMIT 1',
            [user.id]
          );
          if (convs.length === 0) return;
          convId = convs[0].id;
          socket.data = socket.data || {};
          socket.data.conversationId = convId;
        }
        io.to('admins').emit('typing', {
          conversation_id: convId,
          user_id: user.id,
          nama: user.nama,
        });
      } else {
        const conversationId = Number.parseInt(payload.conversation_id, 10);
        if (!Number.isInteger(conversationId) || conversationId < 1) return;
        const [rows] = await pool.query(
          'SELECT user_id FROM conversations WHERE id = ?',
          [conversationId]
        );
        if (rows.length > 0) {
          io.to(`user:${rows[0].user_id}`).emit('typing', {
            conversation_id: conversationId,
          });
        }
      }
    } catch (error) {
      console.error('typing error:', error);
    }
  });
}

module.exports = { setupChatHandler };
