const pool = require('../config/database');

function setupChatHandler(io, socket) {
  const user = socket.user;

  /**
   * message:send - Client sends a message
   * Data: { conversation_id (optional for user), isi, client_id, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran }
   */
  socket.on('message:send', async (data, callback) => {
    try {
      const { isi, client_id, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran } = data;

      if (!client_id) {
        return callback?.({ error: 'client_id diperlukan' });
      }

      if (!isi && !lampiran) {
        return callback?.({ error: 'Pesan atau lampiran diperlukan' });
      }

      // Sanitize text (anti XSS)
      const sanitizedIsi = isi ? isi.substring(0, 2000).replace(/</g, '&lt;').replace(/>/g, '&gt;') : null;

      let conversationId;

      if (user.role === 'user') {
        // User: find or create their conversation
        let [convs] = await pool.query(
          'SELECT id FROM conversations WHERE user_id = ?',
          [user.id]
        );

        if (convs.length === 0) {
          const [result] = await pool.query(
            'INSERT INTO conversations (user_id) VALUES (?)',
            [user.id]
          );
          conversationId = result.insertId;
        } else {
          conversationId = convs[0].id;
        }
      } else {
        // Admin: must specify conversation_id
        conversationId = data.conversation_id;
        if (!conversationId) {
          return callback?.({ error: 'conversation_id diperlukan untuk admin' });
        }
      }

      // Anti-duplicate: check if client_id already exists
      const [existing] = await pool.query(
        'SELECT id, dibuat_pada FROM messages WHERE conversation_id = ? AND client_id = ?',
        [conversationId, client_id]
      );

      if (existing.length > 0) {
        // Already saved, just send ack
        return callback?.({
          success: true,
          id: existing[0].id,
          client_id,
          dibuat_pada: existing[0].dibuat_pada,
        });
      }

      // Insert message
      const [result] = await pool.query(
        `INSERT INTO messages (conversation_id, pengirim_id, pengirim_role, isi, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran, client_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [conversationId, user.id, user.role, sanitizedIsi, lampiran || null, lampiran_nama || null, lampiran_tipe || null, lampiran_ukuran || null, client_id]
      );

      const messageId = result.insertId;

      // Update conversation timestamp
      await pool.query(
        'UPDATE conversations SET terakhir_pesan_pada = NOW() WHERE id = ?',
        [conversationId]
      );

      // Get the full message for broadcasting
      const [msgs] = await pool.query(
        'SELECT id, conversation_id, pengirim_id, pengirim_role, isi, lampiran, lampiran_nama, lampiran_tipe, lampiran_ukuran, client_id, dibuat_pada FROM messages WHERE id = ?',
        [messageId]
      );
      const msg = msgs[0];

      // Send ack to sender
      callback?.({
        success: true,
        id: msg.id,
        client_id,
        dibuat_pada: msg.dibuat_pada,
      });

      // Get conversation user_id for routing
      const [conv] = await pool.query(
        'SELECT user_id FROM conversations WHERE id = ?',
        [conversationId]
      );
      const convUserId = conv[0].user_id;

      if (user.role === 'user') {
        // User sent a message -> notify all admins
        io.to('admins').emit('message:new', {
          id: msg.id,
          conversation_id: msg.conversation_id,
          pengirim_id: msg.pengirim_id,
          pengirim_role: msg.pengirim_role,
          pengirim_nama: user.nama,
          isi: msg.isi,
          lampiran: msg.lampiran,
          lampiran_nama: msg.lampiran_nama,
          lampiran_tipe: msg.lampiran_tipe,
          lampiran_ukuran: msg.lampiran_ukuran,
          client_id: msg.client_id,
          dibuat_pada: msg.dibuat_pada,
        });

        // Update unread count for admins
        const [unread] = await pool.query(
          `SELECT COUNT(*) as count FROM messages m
           JOIN conversations c ON m.conversation_id = c.id
           WHERE m.pengirim_role = 'user' AND m.dibaca_pada IS NULL`
        );
        io.to('admins').emit('unread:update', { unread: unread[0].count });
      } else {
        // Admin sent a message -> notify the user (with fixed identity)
        const [settings] = await pool.query(
          "SELECT kunci, nilai FROM settings WHERE kunci IN ('nama_admin_chat', 'foto_admin_chat')"
        );
        const settingsMap = {};
        settings.forEach((s) => { settingsMap[s.kunci] = s.nilai; });

        io.to(`user:${convUserId}`).emit('message:new', {
          id: msg.id,
          conversation_id: msg.conversation_id,
          // Don't send pengirim_id to user
          pengirim_role: 'admin',
          pengirim_nama: settingsMap.nama_admin_chat || 'Admin AbsensiQR',
          isi: msg.isi,
          lampiran: msg.lampiran,
          lampiran_nama: msg.lampiran_nama,
          lampiran_tipe: msg.lampiran_tipe,
          lampiran_ukuran: msg.lampiran_ukuran,
          client_id: msg.client_id,
          dibuat_pada: msg.dibuat_pada,
        });

        // Also broadcast to other admins
        socket.to('admins').emit('message:new', {
          id: msg.id,
          conversation_id: msg.conversation_id,
          pengirim_id: msg.pengirim_id,
          pengirim_role: msg.pengirim_role,
          pengirim_nama: user.nama,
          isi: msg.isi,
          lampiran: msg.lampiran,
          lampiran_nama: msg.lampiran_nama,
          lampiran_tipe: msg.lampiran_tipe,
          lampiran_ukuran: msg.lampiran_ukuran,
          client_id: msg.client_id,
          dibuat_pada: msg.dibuat_pada,
        });

        // Update unread count for user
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
   * Data: { conversation_id }
   */
  socket.on('message:read', async (data) => {
    try {
      const { conversation_id } = data;
      if (!conversation_id) return;

      // Determine which messages to mark
      const readRole = user.role === 'user' ? 'admin' : 'user';

      await pool.query(
        `UPDATE messages SET dibaca_pada = NOW()
         WHERE conversation_id = ? AND pengirim_role = ? AND dibaca_pada IS NULL`,
        [conversation_id, readRole]
      );

      // Emit updated unread count
      if (user.role === 'user') {
        socket.emit('unread:update', { unread: 0 });
      } else {
        // Recalculate admin unread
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
   * typing - Typing indicator
   * Data: { conversation_id }
   */
  socket.on('typing', (data) => {
    const { conversation_id } = data;
    if (!conversation_id) return;

    if (user.role === 'user') {
      io.to('admins').emit('typing', {
        conversation_id,
        user_id: user.id,
        nama: user.nama,
      });
    } else {
      // Get user_id from conversation to send typing to them
      pool.query('SELECT user_id FROM conversations WHERE id = ?', [conversation_id])
        .then(([rows]) => {
          if (rows.length > 0) {
            io.to(`user:${rows[0].user_id}`).emit('typing', {
              conversation_id,
            });
          }
        })
        .catch(() => {});
    }
  });
}

module.exports = { setupChatHandler };
