

## Pemasangan pada Route / Endpoint

###  Global Limiter (`generalLimiter`)
Dipasang pada file `backend/server.js` sebelum semua route API dipanggil:

```javascript
const { generalLimiter } = require('./middleware/rateLimiter');

// Dipasang setelah helmet dan cors
app.use(generalLimiter);
```

Setiap IP client dibatasi maksimal **300 request per 15 menit** di seluruh endpoint server.

### 3.2 Autentikasi (`authLimiter`)
Dipasang pada `backend/routes/authRoutes.js` pada rute login:

```javascript
router.post(
  '/login',
  authLimiter, // ← Membatasi brute-force login
  [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty(),
  ],
  validate,
  authController.login
);
```


---

## 4. Format Respon Saat Melebihi Batas (HTTP 429)

Ketika client melampaui ambang batas request, server akan langsung memutus request dan mengembalikan status **HTTP 429 (Too Many Requests)** dengan format JSON :

```json
{
  "status": "error",
  "message": "Terlalu banyak percobaan masuk. Silakan coba lagi setelah 15 menit."
}
```

Format ini konsisten dengan utilitas respon TypoKu (`utils/response.js`), sehingga frontend dapat menangani blok error secara seragam via `error.response.data.message` atau `error.message`.

---

## 5. Standar Header HTTP yang Dikirimkan

Semua limiter di dikonfigurasi dengan:

```javascript
standardHeaders: true, // Mengirimkan header standar IETF RateLimit-*
legacyHeaders: false,  // Menonaktifkan header usang X-RateLimit-*
```

Header yang disertakan dalam setiap respons HTTP:

1. `RateLimit-Limit`: Jumlah maksimum request yang diizinkan dalam satu window (misal: `300`).
2. `RateLimit-Remaining`: Sisa kuota request yang tersisa untuk IP tersebut sebelum terblokir.
3. `RateLimit-Reset`: Waktu dalam detik hingga jendela batas waktu direset kembali ke nol.

---

##  Rekomendasi Penanganan di Sisi Frontend

1. **Pendeteksian Status 429:**
   Jika fetch / axios mengembalikan error dengan status HTTP `429`, tampilkan pesan banner atau toast peringatan warna merah kepada user menggunakan `error.message` dari respons backend.
2. **Disable Tombol Sementara:**
   Pada form login atau tombol "Kirim Email Reset", jika terkena 429, tombol dapat dinonaktifkan sementara (*disable*) dan menampilkan countdown berdasarkan header `RateLimit-Reset`.

