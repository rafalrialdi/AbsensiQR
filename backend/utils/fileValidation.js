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

const MIME_TO_EXTENSIONS = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.ms-excel': ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.ms-powerpoint': ['.ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
  'text/plain': ['.txt'],
  'text/csv': ['.csv'],
};

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
};

function getMimeFromExt(ext) {
  return EXT_TO_MIME[String(ext || '').toLowerCase()] || 'application/octet-stream';
}

function sanitizeFilename(rawName, forcedExt = '') {
  const safeExt = ALLOWED_ATTACHMENT_EXTENSIONS.includes(String(forcedExt || '').toLowerCase())
    ? String(forcedExt).toLowerCase()
    : '';
  const baseOnly = path.basename(String(rawName || 'lampiran'))
    .replace(/[\x00-\x1f\x7f"\\/:*?<>|]/g, '_')
    .trim();
  const stem = safeExt && baseOnly.toLowerCase().endsWith(safeExt)
    ? baseOnly.slice(0, -safeExt.length)
    : baseOnly.replace(/\.[^.]+$/, '');
  const cleanStem = (stem || 'lampiran').slice(0, 140);
  return `${cleanStem}${safeExt}`;
}

// Dangerous extensions to always reject
const DANGEROUS_EXTENSIONS = [
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.wsf', '.msi',
  '.js', '.py', '.php', '.rb', '.pl', '.cgi',
  '.html', '.htm', '.svg', '.xml', '.xhtml',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.bz2',
  '.dll', '.so', '.dylib',
  '.com', '.scr', '.pif',
];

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
    const ext = getExtFromMime(declaredMime);
    if (['.txt', '.csv'].includes(ext)) {
      // Scan entire buffer for null bytes or binary control chars, and reject active web markup
      let isCleanText = true;
      for (let i = 0; i < buffer.length; i++) {
        const b = buffer[i];
        if (b === 0x00 || (b >= 0x01 && b <= 0x08) || b === 0x0b || b === 0x0c || (b >= 0x0e && b <= 0x1f)) {
          isCleanText = false;
          break;
        }
      }
      if (isCleanText) {
        const textPreview = buffer.toString('utf8', 0, Math.min(buffer.length, 65536));
        if (!/<(?:script|html|svg|iframe|object|embed|!doctype)\b|javascript:/i.test(textPreview)) {
          detectedMime = declaredMime;
        }
      }
    }
  }

  if (!detectedMime) {
    return { valid: false, detectedType: null, message: 'Jenis file tidak dapat dikenali' };
  }

  // Check if detected type is in allowed list
  if (!ALLOWED_ATTACHMENT_TYPES.includes(detectedMime)) {
    // Legacy Office formats (.doc, .xls, .ppt) are detected as OLE Compound File Binary (application/x-cfb)
    // Reject VBA macro streams and Windows Installer MSI signatures
    if (detectedMime === 'application/x-cfb') {
      const legacyOfficeTypes = [
        'application/msword',
        'application/vnd.ms-excel',
        'application/vnd.ms-powerpoint',
      ];
      const hasMacroOrMsi =
        buffer.includes(Buffer.from('_VBA_PROJECT')) ||
        buffer.includes(Buffer.from('_\x00V\x00B\x00A\x00_\x00P\x00R\x00O\x00J\x00E\x00C\x00T')) ||
        buffer.includes(Buffer.from('\x84\x10\x0c\x00\x00\x00\x00\x00\xc0\x00\x00\x00\x00\x00\x00F'));
      if (legacyOfficeTypes.includes(declaredMime) && !hasMacroOrMsi) {
        return { valid: true, detectedType: declaredMime, message: 'OK' };
      }
    }

    // Modern OOXML Office files (.docx, .xlsx, .pptx) may detect as application/zip:
    // verify ZIP local header, [Content_Types].xml, matching OOXML directory, and absence of vbaProject.bin
    if (detectedMime === 'application/zip') {
      const ooxmlPartByMime = {
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'word/',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xl/',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'ppt/',
      };
      const expectedPart = ooxmlPartByMime[declaredMime];
      const isZipHeader = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
      const hasOoxmlManifest = buffer.includes(Buffer.from('[Content_Types].xml'));
      const hasExpectedPart = expectedPart && buffer.includes(Buffer.from(expectedPart));
      const hasVbaMacro = buffer.includes(Buffer.from('vbaProject.bin'));
      if (isZipHeader && expectedPart && hasOoxmlManifest && hasExpectedPart && !hasVbaMacro) {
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
  if (!result.valid) {
    return result;
  }

  // Enforce strict extension-to-detected-MIME match
  const allowedExtsForMime = MIME_TO_EXTENSIONS[result.detectedType] || [];
  if (!allowedExtsForMime.includes(ext)) {
    return {
      valid: false,
      detectedType: result.detectedType,
      message: `Ekstensi file "${ext}" tidak cocok dengan isi file yang terdeteksi`,
    };
  }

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
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_ATTACHMENT_EXTENSIONS,
  validateFileType,
  validateImageFile,
  validateAttachment,
  getExtFromMime,
  getMimeFromExt,
  sanitizeFilename,
};
