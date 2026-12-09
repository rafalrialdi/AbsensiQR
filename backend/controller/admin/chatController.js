const path = require('path');
const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { getSignedUrl, getSignedUrls } = require('../../utils/storage');
const { sanitizeFilename } = require('../../utils/fileValidation');
const { logAudit } = require('../../utils/audit');

/**
 * GET /api/admin/conversations
 * List all conversations with last message and unread count
 */
async function getConversations(req, res) {
  try {
    const { search } = req.query;

    let query = `
      SELECT c.id, c.user_id, c.terakhir_pesan_pada,
             u.nama, u.nip_email, u.foto_profil, u.jabatan, u.departemen, u.shift_default_id,
             (SELECT COUNT(*) FROM messages m 
              WHERE m.conversation_id = c.id 
              AND m.pengirim_role = 'user' 
              AND m.dibaca_pada IS NULL) as unread_count,
             (SELECT m2.isi FROM messages m2 
              WHERE m2.conversation_id = c.id 
              ORDER BY m2.id DESC LIMIT 1) as last_message,
             (SELECT m3.lampiran_nama FROM messages m3
              WHERE m3.conversation_id = c.id
              ORDER BY m3.id DESC LIMIT 1) as last_lampiran_nama,
             (SELECT m4.lampiran_tipe FROM messages m4
              WHERE m4.conversation_id = c.id
              ORDER BY m4.id DESC LIMIT 1) as last_lampiran_tipe
      FROM conversations c
      JOIN users u ON c.user_id = u.id
    `;
    const params = [];

    if (search) {
      query += ' WHERE u.nama LIKE ? OR u.nip_email LIKE ?';
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY c.terakhir_pesan_pada DESC';

    const [conversations] = await pool.query(query, params);

    // Get signed URLs for user photos
    const fotoPaths = conversations.filter((c) => c.foto_profil).map((c) => c.foto_profil);
    const signedUrls = await getSignedUrls(fotoPaths);

    const formatted = conversations.map((c) => ({
      id: c.id,
      user_id: c.user_id,
      nama: c.nama,
      nip_email: c.nip_email,
      jabatan: c.jabatan,
      departemen: c.departemen,
      shift_default_id: c.shift_default_id,
      foto_profil: c.foto_profil ? (signedUrls[c.foto_profil] || null) : null,
      unread_count: c.unread_count,
      last_message: c.last_message,
      last_lampiran_nama: c.last_lampiran_nama,
      last_lampiran_tipe: c.last_lampiran_tipe,
      terakhir_pesan_pada: c.terakhir_pesan_pada,
    }));

    return sendSuccess(res, 'Daftar percakapan berhasil dimuat', formatted);
  } catch (error) {
    console.error('getConversations error:', error);
    return sendError(res, 'Gagal memuat percakapan', 500);
  }
}

/**
 * GET /api/admin/conversations/:id/messages
 * Get messages for a specific conversation (admin view - shows real admin identity)
 */
async function getConversationMessages(req, res) {
  try {
    const conversationId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(conversationId) || conversationId < 1) {
      return sendError(res, 'Percakapan tidak ditemukan', 404);
    }
    const { before, after, limit: limitStr } = req.query;
    const limit = Math.max(1, Math.min(parseInt(limitStr, 10) || 30, 50));

    // Verify conversation exists
    const [convs] = await pool.query(
      'SELECT id, user_id FROM conversations WHERE id = ?',
      [conversationId]
    );
    if (convs.length === 0) {
      return sendError(res, 'Percakapan tidak ditemukan', 404);
    }

    let query = `
      SELECT m.id, m.conversation_id, m.pengirim_id, m.pengirim_role, m.isi,
             m.lampiran, m.lampiran_nama, m.lampiran_tipe, m.lampiran_ukuran,
             m.client_id, m.dibaca_pada, m.dibuat_pada,
             u.nama as pengirim_nama, u.foto_profil as pengirim_foto
      FROM messages m
      JOIN users u ON m.pengirim_id = u.id
      WHERE m.conversation_id = ?
    `;
    const params = [conversationId];

    const hasBefore = before !== undefined && before !== '';
    const hasAfter = after !== undefined && after !== '';

    if (hasBefore) {
      const beforeId = Number.parseInt(before, 10);
      if (!Number.isInteger(beforeId) || beforeId < 1) {
        return sendError(res, 'Parameter before tidak valid', 400);
      }
      query += ' AND m.id < ?';
      params.push(beforeId);
    }
    if (hasAfter) {
      const afterId = Number.parseInt(after, 10);
      if (!Number.isInteger(afterId) || afterId < 1) {
        return sendError(res, 'Parameter after tidak valid', 400);
      }
      query += ' AND m.id > ?';
      params.push(afterId);
    }

    const ascending = hasAfter && !hasBefore;
    query += ascending ? ' ORDER BY m.id ASC LIMIT ?' : ' ORDER BY m.id DESC LIMIT ?';
    params.push(limit);

    const [messages] = await pool.query(query, params);

    // Collect all file paths for signed URLs
    const filePaths = [];
    messages.forEach((m) => {
      if (m.lampiran) filePaths.push(m.lampiran);
      if (m.pengirim_foto) filePaths.push(m.pengirim_foto);
    });
    const signedUrls = await getSignedUrls(filePaths);

    const formatted = messages.map((m) => ({
      id: m.id,
      conversation_id: m.conversation_id,
      pengirim_id: m.pengirim_id, // Admin can see who sent it
      pengirim_role: m.pengirim_role,
      pengirim_nama: m.pengirim_nama,
      pengirim_foto: m.pengirim_foto ? (signedUrls[m.pengirim_foto] || null) : null,
      isi: m.isi,
      lampiran: m.lampiran ? (signedUrls[m.lampiran] || null) : null,
      lampiran_path: m.lampiran, // Admin gets raw path for "use as attendance attachment"
      lampiran_nama: m.lampiran_nama,
      lampiran_tipe: m.lampiran_tipe,
      lampiran_ukuran: m.lampiran_ukuran,
      client_id: m.client_id,
      dibaca_pada: m.dibaca_pada,
      dibuat_pada: m.dibuat_pada,
    }));

    if (!ascending) formatted.reverse();

    return sendSuccess(res, 'Pesan berhasil dimuat', {
      conversation_id: conversationId,
      user_id: convs[0].user_id,
      messages: formatted,
      has_more: messages.length === limit,
    });
  } catch (error) {
    console.error('getConversationMessages error:', error);
    return sendError(res, 'Gagal memuat pesan', 500);
  }
}

/**
 * GET /api/admin/conversations/:id/lampiran
 * List all attachments in a conversation (for "Ambil dari chat" feature)
 */
async function getConversationAttachments(req, res) {
  try {
    const conversationId = parseInt(req.params.id, 10);

    const [attachments] = await pool.query(
      `SELECT m.id, m.lampiran, m.lampiran_nama, m.lampiran_tipe, m.lampiran_ukuran, m.dibuat_pada
       FROM messages m
       WHERE m.conversation_id = ? AND m.lampiran IS NOT NULL AND m.pengirim_role = 'user'
       ORDER BY m.id DESC`,
      [conversationId]
    );

    const paths = attachments.filter((a) => a.lampiran).map((a) => a.lampiran);
    const signedUrls = await getSignedUrls(paths);

    const formatted = attachments.map((a) => ({
      message_id: a.id,
      url: signedUrls[a.lampiran] || null,
      path: a.lampiran,
      nama: a.lampiran_nama,
      tipe: a.lampiran_tipe,
      ukuran: a.lampiran_ukuran,
      dibuat_pada: a.dibuat_pada,
    }));

    return sendSuccess(res, 'Lampiran berhasil dimuat', formatted);
  } catch (error) {
    console.error('getConversationAttachments error:', error);
    return sendError(res, 'Gagal memuat lampiran', 500);
  }
}

/**
 * GET /api/admin/conversations/:conversationId/messages/:messageId/lampiran/download
 * Membuat signed URL BARU setiap kali dipanggil (tanpa cache) untuk mengunduh lampiran.
 */
async function downloadConversationAttachment(req, res) {
  try {
    // Signed URL bersifat sementara: jangan pernah disimpan di cache browser/proxy.
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    const conversationId = Number.parseInt(req.params.conversationId, 10);
    const messageId = Number.parseInt(req.params.messageId, 10);
    if (!Number.isInteger(conversationId) || !Number.isInteger(messageId)) {
      return sendError(res, 'Lampiran tidak ditemukan', 404);
    }

    const [rows] = await pool.query(
      `SELECT lampiran, lampiran_nama
       FROM messages
       WHERE id = ? AND conversation_id = ? AND lampiran IS NOT NULL
       LIMIT 1`,
      [messageId, conversationId]
    );
    if (!rows.length) return sendError(res, 'Lampiran tidak ditemukan', 404);

    // TTL pendek: link hanya berlaku beberapa menit setelah diklik.
    const objExt = path.extname(rows[0].lampiran).toLowerCase();
    const safeDownloadName = rows[0].lampiran_nama
      ? sanitizeFilename(rows[0].lampiran_nama, objExt)
      : null;
    const signedUrl = await getSignedUrl(rows[0].lampiran, 120, safeDownloadName || true);
    if (!signedUrl) return sendError(res, 'Gagal menyiapkan unduhan lampiran', 500);

    await logAudit(req.user.id, 'DOWNLOAD_CHAT_ATTACHMENT', 'messages', messageId, null, {
      conversation_id: conversationId,
      lampiran: rows[0].lampiran,
    });

    return sendSuccess(res, 'URL unduhan lampiran berhasil dibuat', {
      url: signedUrl,
      nama: safeDownloadName,
      expires_in: 120,
    });
  } catch (error) {
    console.error('downloadConversationAttachment error:', error);
    return sendError(res, 'Gagal mengunduh lampiran', 500);
  }
}

/**
 * GET /api/admin/chat/unread
 * Get total unread count across all conversations (for admin badge)
 */
async function getAdminUnreadCount(req, res) {
  try {
    const [result] = await pool.query(
      `SELECT COUNT(*) as count
       FROM messages m
       JOIN conversations c ON m.conversation_id = c.id
       WHERE m.pengirim_role = 'user' AND m.dibaca_pada IS NULL`
    );

    return sendSuccess(res, 'OK', { unread: result[0].count });
  } catch (error) {
    console.error('getAdminUnreadCount error:', error);
    return sendError(res, 'Gagal mengambil jumlah belum dibaca', 500);
  }
}

module.exports = {
  getConversations,
  getConversationMessages,
  getConversationAttachments,
  downloadConversationAttachment,
  getAdminUnreadCount,
};
