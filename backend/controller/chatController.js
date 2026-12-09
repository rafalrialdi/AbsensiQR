const path = require('path');
const sharp = require('sharp');
const pool = require('../config/database');
const { sendSuccess, sendError } = require('../utils/response');
const { getSignedUrl, getSignedUrls, uploadFile } = require('../utils/storage');
const {
  validateAttachment,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_IMAGE_EXTENSIONS,
  sanitizeFilename,
} = require('../utils/fileValidation');
const { trackPendingUpload } = require('../utils/pendingUploads');
const { dayjs } = require('../utils/helpers');

/**
 * GET /api/chat/messages
 * Query: before (id), after (id), limit (default 30)
 * User gets their own conversation only
 */
async function getMessages(req, res) {
  try {
    const userId = req.user.id;
    const { before, after, limit: limitStr } = req.query;
    const limit = Math.max(1, Math.min(parseInt(limitStr, 10) || 30, 50));

    // Find or create conversation safely (avoid duplicate race)
    await pool.query('INSERT IGNORE INTO conversations (user_id) VALUES (?)', [userId]);
    const [convs] = await pool.query(
      'SELECT id FROM conversations WHERE user_id = ? LIMIT 1',
      [userId]
    );
    const conversationId = convs[0].id;

    let query = `
      SELECT m.id, m.conversation_id, m.pengirim_role, m.isi,
             m.lampiran, m.lampiran_nama, m.lampiran_tipe, m.lampiran_ukuran,
             m.client_id, m.dibaca_pada, m.dibuat_pada
      FROM messages m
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

    // Saat recovery (?after=lastId), urutkan ASC supaya pesan tertua yang terlewat tidak hilang
    const ascending = hasAfter && !hasBefore;
    query += ascending ? ' ORDER BY m.id ASC LIMIT ?' : ' ORDER BY m.id DESC LIMIT ?';
    params.push(limit);

    const [messages] = await pool.query(query, params);

    // Get settings for admin chat identity
    const [settings] = await pool.query(
      "SELECT kunci, nilai FROM settings WHERE kunci IN ('nama_admin_chat', 'foto_admin_chat')"
    );
    const settingsMap = {};
    settings.forEach((s) => { settingsMap[s.kunci] = s.nilai; });

    // Generate signed URLs for attachments
    const lampiranPaths = messages.filter((m) => m.lampiran).map((m) => m.lampiran);
    const signedUrls = await getSignedUrls(lampiranPaths);

    // Get admin chat photo signed URL
    let fotoAdminChatUrl = null;
    if (settingsMap.foto_admin_chat) {
      fotoAdminChatUrl = await getSignedUrl(settingsMap.foto_admin_chat);
    }

    // Format messages - hide admin identity from user
    const formatted = messages.map((m) => ({
      id: m.id,
      conversation_id: m.conversation_id,
      pengirim_role: m.pengirim_role,
      // For admin messages: use fixed identity, don't send pengirim_id
      pengirim_nama: m.pengirim_role === 'admin'
        ? (settingsMap.nama_admin_chat || 'Admin AbsensiQR')
        : req.user.nama,
      pengirim_foto: m.pengirim_role === 'admin'
        ? fotoAdminChatUrl
        : null,
      isi: m.isi,
      lampiran: m.lampiran ? (signedUrls[m.lampiran] || null) : null,
      lampiran_nama: m.lampiran_nama,
      lampiran_tipe: m.lampiran_tipe,
      lampiran_ukuran: m.lampiran_ukuran,
      client_id: m.client_id,
      dibaca_pada: m.dibaca_pada,
      dibuat_pada: m.dibuat_pada,
    }));

    // Reverse only when queried DESC so output is always chronological
    if (!ascending) formatted.reverse();

    return sendSuccess(res, 'Pesan berhasil dimuat', {
      conversation_id: conversationId,
      admin_identity: {
        nama: settingsMap.nama_admin_chat || 'Admin AbsensiQR',
        foto_url: fotoAdminChatUrl,
      },
      messages: formatted,
      has_more: messages.length === limit,
    });
  } catch (error) {
    console.error('getMessages error:', error);
    return sendError(res, 'Gagal memuat pesan', 500);
  }
}

/**
 * POST /api/chat/upload
 * Upload chat attachment (user side)
 */
async function uploadChatFile(req, res) {
  try {
    if (!req.file) {
      return sendError(res, 'File tidak ditemukan', 400);
    }

    const { buffer, originalname, mimetype, size } = req.file;

    // Validate attachment
    const validation = await validateAttachment(buffer, mimetype, originalname);
    if (!validation.valid) {
      return sendError(res, validation.message, 400);
    }

    let finalBuffer = buffer;
    let finalMime = validation.detectedType || mimetype;
    let finalExt = path.extname(originalname).toLowerCase();
    let finalSize = size;

    // Strip EXIF metadata on uploaded chat images
    if (ALLOWED_IMAGE_TYPES.includes(finalMime)) {
      finalBuffer = await sharp(buffer).rotate().jpeg({ quality: 85 }).toBuffer();
      finalMime = 'image/jpeg';
      finalExt = '.jpg';
      finalSize = finalBuffer.length;
    }

    const safeName = sanitizeFilename(originalname, finalExt);
    const now = dayjs();
    const folder = `chat/${req.user.id}/${now.format('YYYY')}/${now.format('MM')}`;

    const result = await uploadFile(finalBuffer, folder, safeName, finalMime);
    if (result.error) {
      return sendError(res, 'Gagal mengunggah file', 500);
    }

    trackPendingUpload(result.path);

    return sendSuccess(res, 'File berhasil diunggah', {
      path: result.path,
      nama: safeName,
      tipe: finalMime,
      ukuran: finalSize,
    });
  } catch (error) {
    console.error('uploadChatFile error:', error);
    return sendError(res, 'Gagal mengunggah file', 500);
  }
}

/**
 * GET /api/chat/messages/:id/lampiran
 * Get signed URL for a message attachment (user can only access own conversation)
 */
async function getAttachment(req, res) {
  try {
    const userId = req.user.id;
    const messageId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(messageId) || messageId < 1) {
      return sendError(res, 'Lampiran tidak ditemukan', 404);
    }

    const [messages] = await pool.query(
      `SELECT m.lampiran, m.lampiran_nama, m.lampiran_tipe
       FROM messages m
       JOIN conversations c ON m.conversation_id = c.id
       WHERE m.id = ? AND c.user_id = ? AND m.lampiran IS NOT NULL`,
      [messageId, userId]
    );

    if (messages.length === 0) {
      return sendError(res, 'Lampiran tidak ditemukan', 404);
    }

    const msg = messages[0];
    const objExt = path.extname(msg.lampiran).toLowerCase();
    const isImage = ALLOWED_IMAGE_EXTENSIONS.includes(objExt);
    const safeDownloadName = sanitizeFilename(msg.lampiran_nama, objExt);
    const signedUrl = await getSignedUrl(msg.lampiran, 600, isImage ? false : (safeDownloadName || true));

    if (!signedUrl) {
      return sendError(res, 'Gagal membuat URL lampiran', 500);
    }

    return sendSuccess(res, 'URL lampiran berhasil dibuat', {
      url: signedUrl,
      nama: msg.lampiran_nama,
      tipe: msg.lampiran_tipe,
    });
  } catch (error) {
    console.error('getAttachment error:', error);
    return sendError(res, 'Gagal mengambil lampiran', 500);
  }
}

/**
 * GET /api/chat/unread
 * Get unread message count for current user
 */
async function getUnreadCount(req, res) {
  try {
    const userId = req.user.id;

    const [result] = await pool.query(
      `SELECT COUNT(*) as count
       FROM messages m
       JOIN conversations c ON m.conversation_id = c.id
       WHERE c.user_id = ?
         AND m.pengirim_role = 'admin'
         AND m.dibaca_pada IS NULL`,
      [userId]
    );

    return sendSuccess(res, 'OK', { unread: result[0].count });
  } catch (error) {
    console.error('getUnreadCount error:', error);
    return sendError(res, 'Gagal mengambil jumlah belum dibaca', 500);
  }
}

module.exports = { getMessages, uploadChatFile, getAttachment, getUnreadCount };
