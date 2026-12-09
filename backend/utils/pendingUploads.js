const { deleteFile } = require('./storage');

const ORPHAN_TTL_MS = 60 * 60 * 1000; // 1 hour
const CLEANUP_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const pendingUploads = new Map();

function trackPendingUpload(filePath) {
  if (!filePath) return;
  pendingUploads.set(filePath, Date.now());
}

function markUploadAttached(filePath) {
  if (!filePath) return;
  pendingUploads.delete(filePath);
}

async function cleanupOrphanedUploads() {
  const cutoff = Date.now() - ORPHAN_TTL_MS;
  for (const [filePath, createdAt] of pendingUploads.entries()) {
    if (createdAt <= cutoff) {
      pendingUploads.delete(filePath);
      await deleteFile(filePath).catch(() => {});
    }
  }
}

setInterval(() => {
  cleanupOrphanedUploads().catch(() => {});
}, CLEANUP_INTERVAL_MS).unref();

module.exports = {
  trackPendingUpload,
  markUploadAttached,
  cleanupOrphanedUploads,
};
