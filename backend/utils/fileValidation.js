const path = require('path');

// Allowed MIME types mapped by context
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
];

const ALLOWED_ATTACHMENT_TYPES = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_DOCUMENT_TYPES];

// Allowed extensions
const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const ALLOWED_DOCUMENT_EXTENSIONS = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv',
];
const ALLOWED_ATTACHMENT_EXTENSIONS = [...ALLOWED_IMAGE_EXTENSIONS, ...ALLOWED_DOCUMENT_EXTENSIONS];

// Dangerous extensions to always reject
const DANGEROUS_EXTENSIONS = [
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.wsf', '.msi',
  '.js', '.py', '.php', '.rb', '.pl', '.cgi',
  '.html', '.htm', '.svg', '.xml', '.xhtml',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.bz2',
  '.dll', '.so', '.dylib',
  '.com', '.scr', '.pif',
];

// Magic bytes signatures
const MAGIC_BYTES = {
  'image/jpeg': [Buffer.from([0xff, 0xd8, 0xff])],
  'image/png': [Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  'image/webp': [Buffer.from('RIFF'), Buffer.from('WEBP')], // bytes 0-3 = RIFF, bytes 8-11 = WEBP
  'application/pdf': [Buffer.from('%PDF')],
  // DOCX, XLSX, PPTX are ZIP-based: PK\x03\x04
  'application/zip': [Buffer.from([0x50, 0x4b, 0x03, 0x04])],
};

/**
 * Validate file by checking magic bytes
 * @param {Buffer} buffer - File buffer
 * @param {string} declaredMime - MIME type declared by client
 * @returns {{ valid: boolean, detectedType: string|null, message: string }}
 */
async function validateFileType(buffer, declaredMime) {
  // Try to detect using file-type library
  const FileType = require('file-type');
  const detected = await FileType.fromBuffer(buffer);

  let detectedMime = null;

  if (detected) {
    detectedMime = detected.mime;
  } else {
    // For text files (txt, csv) file-type returns undefined
    // Check if it's valid text content
    const ext = getExtFromMime(declaredMime);
    if (['.txt', '.csv'].includes(ext)) {
      // Check if content is valid UTF-8 text (no null bytes in first 8KB)
      const sample = buffer.slice(0, 8192);
      const hasNullBytes = sample.includes(0x00);
      if (!hasNullBytes) {
        detectedMime = declaredMime;
      }
    }
  }

  if (!detectedMime) {
    return { valid: false, detectedType: null, message: 'Jenis file tidak dapat dikenali' };
  }

  // Check if detected type is in allowed list
  if (!ALLOWED_ATTACHMENT_TYPES.includes(detectedMime)) {
    // Legacy Office formats (.doc, .xls, .ppt) are detected as OLE Compound File Binary (application/x-cfb)
    if (detectedMime === 'application/x-cfb') {
      const legacyOfficeTypes = [
        'application/msword',
        'application/vnd.ms-excel',
        'application/vnd.ms-powerpoint',
      ];
      if (legacyOfficeTypes.includes(declaredMime)) {
        return { valid: true, detectedType: declaredMime, message: 'OK' };
      }
    }

    // Modern OOXML Office files (.docx, .xlsx, .pptx) may occasionally detect as application/zip:
    // verify OOXML manifest marker "[Content_Types].xml" so plain .zip archives cannot bypass the ban.
    if (detectedMime === 'application/zip') {
      const officeTypes = [
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      ];
      const hasOoxmlManifest = buffer.includes(Buffer.from('[Content_Types].xml'));
      if (officeTypes.includes(declaredMime) && hasOoxmlManifest) {
        return { valid: true, detectedType: declaredMime, message: 'OK' };
      }
    }

    return {
      valid: false,
      detectedType: detectedMime,
      message: `Jenis file "${detectedMime}" tidak diizinkan. Hanya gambar (JPG, PNG, WebP) dan dokumen (PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV) yang diterima.`,
    };
  }

  return { valid: true, detectedType: detectedMime, message: 'OK' };
}

/**
 * Validate file for image upload (foto absen, foto profil)
 */
async function validateImageFile(buffer, declaredMime, maxSizeMB = 5) {
  // Size check
  const maxBytes = maxSizeMB * 1024 * 1024;
  if (buffer.length > maxBytes) {
    return { valid: false, message: `Ukuran file melebihi batas ${maxSizeMB} MB` };
  }

  // Type check
  const FileType = require('file-type');
  const detected = await FileType.fromBuffer(buffer);

  if (!detected || !ALLOWED_IMAGE_TYPES.includes(detected.mime)) {
    return { valid: false, message: 'Hanya file gambar JPG, PNG, atau WebP yang diterima' };
  }

  return { valid: true, detectedType: detected.mime, message: 'OK' };
}

/**
 * Validate attachment file (chat, absen manual)
 */
async function validateAttachment(buffer, declaredMime, originalName, maxSizeMB = 10) {
  // Size check
  const maxBytes = maxSizeMB * 1024 * 1024;
  if (buffer.length > maxBytes) {
    return { valid: false, message: `Ukuran file melebihi batas ${maxSizeMB} MB` };
  }

  // Extension check
  const ext = path.extname(originalName).toLowerCase();
  if (DANGEROUS_EXTENSIONS.includes(ext)) {
    return { valid: false, message: `Jenis file "${ext}" tidak diizinkan` };
  }

  if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(ext)) {
    return { valid: false, message: `Jenis file "${ext}" tidak diizinkan. Hanya gambar dan dokumen yang diterima.` };
  }

  // Magic bytes check
  const result = await validateFileType(buffer, declaredMime);
  return result;
}

function getExtFromMime(mime) {
  const map = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
    'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/vnd.ms-excel': '.xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
    'application/vnd.ms-powerpoint': '.ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
    'text/plain': '.txt',
    'text/csv': '.csv',
  };
  return map[mime] || '.bin';
}

module.exports = {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_DOCUMENT_TYPES,
  ALLOWED_ATTACHMENT_TYPES,
  validateFileType,
  validateImageFile,
  validateAttachment,
  getExtFromMime,
};
