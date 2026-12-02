const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router();

const {
  getUsers,
  createUser,
  getUserById,
  updateUser,
  resetPassword,
  toggleAktif,
  uploadUserFoto,
} = require('../../controller/admin/userController');
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const validate = require('../../middleware/validate');
const { uploadFotoProfil } = require('../../middleware/upload');

// All routes require authentication + admin role
router.use(authenticate, adminOnly);

// GET /api/admin/users
router.get('/', getUsers);

// POST /api/admin/users
router.post(
  '/',
  [
    body('nama')
      .notEmpty()
      .withMessage('Nama wajib diisi')
      .isLength({ max: 120 })
      .withMessage('Nama maksimal 120 karakter')
      .trim(),
    body('nip_email')
      .notEmpty()
      .withMessage('NIP/email wajib diisi')
      .isLength({ max: 160 })
      .withMessage('NIP/email maksimal 160 karakter')
      .trim(),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password minimal 8 karakter'),
    body('role')
      .isIn(['user', 'admin'])
      .withMessage('Role harus user atau admin'),
    body('nik')
      .optional({ values: 'falsy' })
      .isLength({ max: 40 })
      .withMessage('NIK maksimal 40 karakter')
      .trim(),
    body('jabatan')
      .optional({ values: 'falsy' })
      .isLength({ max: 100 })
      .withMessage('Jabatan maksimal 100 karakter')
      .trim(),
    body('departemen')
      .optional({ values: 'falsy' })
      .isLength({ max: 100 })
      .withMessage('Departemen maksimal 100 karakter')
      .trim(),
    body('penempatan')
      .optional({ values: 'falsy' })
      .isLength({ max: 100 })
      .withMessage('Penempatan maksimal 100 karakter')
      .trim(),
    body('atasan_langsung')
      .optional({ values: 'falsy' })
      .isLength({ max: 100 })
      .withMessage('Atasan langsung maksimal 100 karakter')
      .trim(),
    body('tanggal_mulai')
      .optional({ values: 'falsy' })
      .isISO8601()
      .withMessage('Format tanggal mulai tidak valid'),
    body('tanggal_berhenti')
      .optional({ values: 'falsy' })
      .isISO8601()
      .withMessage('Format tanggal berhenti tidak valid'),
    body('hari_kerja')
      .optional({ values: 'falsy' })
      .isArray()
      .withMessage('Hari kerja harus berupa array'),
    body('shift_default_id')
      .optional({ values: 'falsy' })
      .isInt({ min: 1 })
      .withMessage('Shift default ID harus berupa angka positif'),
  ],
  validate,
  createUser
);

// GET /api/admin/users/:id
router.get(
  '/:id',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID user tidak valid'),
  ],
  validate,
  getUserById
);

// PUT /api/admin/users/:id
router.put(
  '/:id',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID user tidak valid'),
    body('nama')
      .optional()
      .notEmpty()
      .withMessage('Nama tidak boleh kosong')
      .isLength({ max: 120 })
      .withMessage('Nama maksimal 120 karakter')
      .trim(),
    body('nip_email')
      .optional()
      .notEmpty()
      .withMessage('NIP/email tidak boleh kosong')
      .isLength({ max: 160 })
      .withMessage('NIP/email maksimal 160 karakter')
      .trim(),
    body('role')
      .optional()
      .isIn(['user', 'admin'])
      .withMessage('Role harus user atau admin'),
    body('nik')
      .optional({ values: 'falsy' })
      .isLength({ max: 40 })
      .withMessage('NIK maksimal 40 karakter')
      .trim(),
    body('jabatan')
      .optional({ values: 'falsy' })
      .isLength({ max: 100 })
      .withMessage('Jabatan maksimal 100 karakter')
      .trim(),
    body('departemen')
      .optional({ values: 'falsy' })
      .isLength({ max: 100 })
      .withMessage('Departemen maksimal 100 karakter')
      .trim(),
    body('penempatan')
      .optional({ values: 'falsy' })
      .isLength({ max: 100 })
      .withMessage('Penempatan maksimal 100 karakter')
      .trim(),
    body('atasan_langsung')
      .optional({ values: 'falsy' })
      .isLength({ max: 100 })
      .withMessage('Atasan langsung maksimal 100 karakter')
      .trim(),
    body('tanggal_mulai')
      .optional({ values: 'falsy' })
      .isISO8601()
      .withMessage('Format tanggal mulai tidak valid'),
    body('tanggal_berhenti')
      .optional({ values: 'falsy' })
      .isISO8601()
      .withMessage('Format tanggal berhenti tidak valid'),
    body('hari_kerja')
      .optional({ values: 'falsy' })
      .isArray()
      .withMessage('Hari kerja harus berupa array'),
    body('shift_default_id')
      .optional({ values: 'falsy' })
      .isInt({ min: 1 })
      .withMessage('Shift default ID harus berupa angka positif'),
  ],
  validate,
  updateUser
);

// POST /api/admin/users/:id/reset-password
router.post(
  '/:id/reset-password',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID user tidak valid'),
  ],
  validate,
  resetPassword
);

// POST /api/admin/users/:id/toggle-aktif
router.post(
  '/:id/toggle-aktif',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID user tidak valid'),
  ],
  validate,
  toggleAktif
);

// PUT /api/admin/users/:id/foto
router.put(
  '/:id/foto',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID user tidak valid'),
  ],
  validate,
  uploadFotoProfil.single('foto'),
  uploadUserFoto
);

module.exports = router;
