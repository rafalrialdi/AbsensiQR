# Middleware

## authenticate

Memverifikasi token JWT dari header `Authorization`.

```js
const { verifyAccessToken } = require('../utils/tokens');
const { sendError } = require('../utils/response');

function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return sendError(res, 'Silakan login terlebih dahulu', 401);
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return sendError(res, 'Silakan login terlebih dahulu', 401);
    }

    const decoded = verifyAccessToken(token);
    req.user = decoded;
    return next();
  } catch (error) {
    return sendError(res, 'Token tidak valid atau sudah kedaluwarsa', 401);
  }
}

module.exports = authenticate;
```

| Kondisi | Response |
|---|---|
| Header `Authorization` tidak ada / tidak diawali `Bearer ` | `401` — Silakan login terlebih dahulu |
| Token kosong | `401` — Silakan login terlebih dahulu |
| Token tidak valid / kedaluwarsa | `401` — Token tidak valid atau sudah kedaluwarsa |
| Sukses | `req.user` diisi dari payload token, lanjut ke handler berikutnya |

---

## validate

Mengecek hasil validasi `express-validator` dan mengembalikan error pertama jika ada.

```js
const { validationResult } = require('express-validator');
const { sendError } = require('../utils/response');

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg,
    }));
    return sendError(res, formattedErrors[0].message, 422, formattedErrors);
  }
  return next();
}

module.exports = validate;
```

| Kondisi | Response |
|---|---|
| Ada error validasi | `422` — pesan error pertama + array `{ field, message }` |
| Tidak ada error | Lanjut ke handler berikutnya |

---

## adminOnly

Memastikan user yang sudah ter-autentikasi memiliki role `admin`. Harus dipasang **setelah** `authenticate`.

```js
const { sendError } = require('../utils/response');

function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return sendError(res, 'Akses ditolak. Hanya admin yang diizinkan.', 403);
  }
  return next();
}

module.exports = adminOnly;
```

| Kondisi | Response |
|---|---|
| `req.user` tidak ada | `403` — Akses ditolak. Hanya admin yang diizinkan. |
| `req.user.role` bukan `admin` | `403` — Akses ditolak. Hanya admin yang diizinkan. |
| `req.user.role === 'admin'` | Lanjut ke handler berikutnya |

### Contoh penggunaan

```js
const authenticate = require('./middleware/authenticate');
const adminOnly = require('./middleware/adminOnly');

router.get('/admin/users', authenticate, adminOnly, getAllUsers);
router.delete('/admin/users/:id', authenticate, adminOnly, deleteUser);
```
