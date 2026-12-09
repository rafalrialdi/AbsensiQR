const { supabase, BUCKET } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const { getExtFromMime, ALLOWED_ATTACHMENT_EXTENSIONS } = require('./fileValidation');

/**
 * Upload file to Supabase Storage
 * @param {Buffer} fileBuffer - File buffer
 * @param {string} folder - Folder path (e.g., 'foto-absen/2026/11')
 * @param {string} originalName - Original file name
 * @param {string} contentType - MIME type
 * @returns {Promise<{path: string, error: string|null}>}
 */
async function uploadFile(fileBuffer, folder, originalName, contentType) {
  const mimeExt = getExtFromMime(contentType);
  const origExt = path.extname(originalName || '').toLowerCase();
  const ext = mimeExt !== '.bin'
    ? mimeExt
    : (ALLOWED_ATTACHMENT_EXTENSIONS.includes(origExt) ? origExt : '.bin');
  const fileName = `${uuidv4()}${ext}`;
  const filePath = `${folder}/${fileName}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, fileBuffer, {
      contentType,
      upsert: false,
    });

  if (error) {
    console.error('Supabase upload error:', error);
    return { path: null, error: error.message };
  }

  return { path: filePath, error: null };
}

/**
 * Delete file from Supabase Storage
 * @param {string} filePath - File path in bucket
 */
async function deleteFile(filePath) {
  if (!filePath) return;

  const { error } = await supabase.storage.from(BUCKET).remove([filePath]);
  if (error) {
    console.error('Supabase delete error:', error);
  }
}

/**
 * Generate signed URL for a file (10 minutes = 600 seconds)
 * @param {string} filePath - File path in bucket
 * @param {number} expiresIn - Seconds (default 600)
 * @returns {Promise<string|null>}
 */
async function getSignedUrl(filePath, expiresIn = 600, download = false) {
  if (!filePath) return null;

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(filePath, expiresIn, download ? { download } : undefined);

  if (error) {
    console.error('Supabase signed URL error:', error);
    return null;
  }

  return data.signedUrl;
}

/**
 * Copy file within Supabase Storage (e.g., chat attachment -> lampiran-absen)
 * @param {string} srcPath - Source path in bucket
 * @param {string} destFolder - Destination folder path
 * @param {string} originalName - Original file name (for extension)
 * @returns {Promise<{path: string|null, error: string|null}>}
 */
async function copyFile(srcPath, destFolder) {
  const ext = path.extname(srcPath || '').toLowerCase();
  if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(ext)) {
    return { path: null, error: 'Ekstensi file sumber tidak diizinkan' };
  }
  const fileName = `${uuidv4()}${ext}`;
  const destPath = `${destFolder}/${fileName}`;

  const { error } = await supabase.storage.from(BUCKET).copy(srcPath, destPath);
  if (error) {
    console.error('Supabase copy error:', error);
    return { path: null, error: error.message };
  }

  return { path: destPath, error: null };
}

/**
 * Generate signed URLs for multiple files
 * @param {string[]} filePaths - Array of file paths
 * @param {number} expiresIn - Seconds (default 600)
 * @returns {Promise<Object>} Map of path -> signedUrl
 */
async function getSignedUrls(filePaths, expiresIn = 600) {
  const validPaths = [...new Set(filePaths.filter(Boolean))];
  if (validPaths.length === 0) return {};

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(validPaths, expiresIn);

  if (error || !Array.isArray(data)) {
    console.error('Supabase batch signed URL error:', error);
    return {};
  }

  const result = {};
  data.forEach((item) => {
    if (item && item.signedUrl) {
      result[item.path] = item.signedUrl;
    }
  });

  return result;
}

module.exports = { uploadFile, deleteFile, copyFile, getSignedUrl, getSignedUrls };
