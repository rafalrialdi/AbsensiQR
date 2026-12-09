# AbsensiQR

Sistem presensi karyawan berbasis **QR Code**, **verifikasi GPS**, dan **foto lokasi** dengan antarmuka web responsif (Desktop & Mobile) untuk **Admin** dan **Karyawan**, dilengkapi pemantauan serta chat dua arah realtime menggunakan **Socket.IO**.

---

## Fitur Utama

### Portal Karyawan (`/absensi`, `/chat`, `/setting`)
- **Presensi Harian via QR + GPS + Foto**:
  - Ambil foto lokasi & wajah, pilih shift kerja, lalu pindai QR Code lokasi kerja menggunakan kamera (`jsQR`).
  - Validasi server-side untuk sesi aktif, token QR lokasi, jarak koordinat GPS (Haversine), batas akurasi GPS, validasi magic bytes file, dan pencegahan absensi ganda per hari.
- **Riwayat & Kalender Kehadiran**: Navigasi harian, kalender bulanan dengan penanda status (*Hadir*, *Terlambat*, *Izin*, *Sakit*, *Alpha*, *Libur*), dan ringkasan performa bulanan.
- **Chat Admin Realtime**: Kirim pesan teks dan lampiran (gambar/dokumen hingga 10 MB) dengan status kirim, retry otomatis, tanda dibaca, serta sinkronisasi nama & foto admin secara realtime.
- **Pengaturan Akun**: Lihat data profil penugasan kerja (read-only), ganti foto profil, dan ubah password dengan validasi Zod (minimal 8 karakter).

### Portal Admin (`/admin/*`)
- **Dashboard Realtime**:
  - Kontrol buka/tutup sesi absensi per lokasi lengkap dengan hitung mundur otomatis.
  - 5 kartu ringkasan harian (*Terjadwal*, *Hadir*, *Terlambat*, *Izin & Sakit*, *Belum Absen*).
  - 3 grafik analitik interaktif (`Chart.js`): **Tren Kehadiran 14 Hari**, **Status Hari Ini**, dan **Terlambat & Alpha Bulan Ini**.
  - Tabel presensi masuk realtime dan aksi cepat **Absen Manual** / **Tandai Izin & Sakit** beserta lampiran.
- **Rekap Absensi & Ekspor**: Filter presensi detail, modal detail & koreksi status, tab **Ringkasan Bulanan** per karyawan, serta ekspor laporan ke **CSV** dan **XLSX**.
- **Manajemen User & Jadwal**: Tambah/edit/detail karyawan, reset password, aktif/nonaktifkan akun, pengaturan hari kerja, shift default, pengecualian jadwal (*libur/masuk*), dan tukar jadwal.
- **Chat Karyawan Realtime**: Daftar percakapan dengan badge unread, kirim/unduh lampiran (signed URL), serta aksi cepat langsung dari percakapan (Absen Manual, Tukar Jadwal, Reset Password).
- **Pengaturan Sistem**:
  - **Lokasi & QR**: Titik koordinat GPS, peta pratinjau, radius toleransi, buat ulang kode QR (*regenerate*), dan cetak lembar QR.
  - **Shift & Hari Libur**: Kelola jam kerja, toleransi keterlambatan, dan hari libur nasional/perusahaan beserta pratinjau dampak.
  - **Pengaturan Umum**: Durasi sesi absen, batas akurasi GPS, ukuran maksimal foto, zona waktu (`WIB`/`WITA`/`WIT`), serta nama & foto admin di chat (tercatat di `audit_logs`).

### Keamanan & Autentikasi
- Autentikasi **JWT** dengan `token_version` untuk invalidasi sesi saat logout, ganti password, reset password, atau penonaktifan akun.
- Proteksi rute berbasis token dan role (`admin` / `user`) di sisi frontend dan backend.
- Validasi file berbasis *magic bytes* (`file-type`), kompresi & penghapusan metadata EXIF (`sharp`), penyimpanan privat via **Supabase Storage** dengan *signed URL* berjangka waktu, serta rate limiting dan `helmet`.

---

## Teknologi

| Layer | Stack |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router v7, TanStack Query v5 (persist cache), React Hook Form + Zod, Chart.js (`react-chartjs-2`), `jsQR`, Radix UI, GSAP + ScrollTrigger, Lenis, Socket.IO Client, Lucide Icons, Oxlint |
| **Backend** | Node.js, Express 5, MySQL (`mysql2`), Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, `express-validator`, `express-rate-limit`, `helmet`, `cors`, `morgan`, `multer`, `sharp`, `file-type`, `qrcode`, `exceljs`, `csv-stringify`, `@supabase/supabase-js` |

---

## Struktur Direktori

```text
Absensi-QR/
├── backend/
│   ├── config/             # Koneksi MySQL pool & client Supabase Storage
│   ├── controller/         # Handler REST API (auth, attendance, chat, profile, admin/*)
│   ├── middleware/         # JWT auth, role guard, upload multer, rate limiter, validator
│   ├── routes/             # Definisi endpoint /api/* & /api/admin/*
│   ├── scripts/            # seed.js untuk inisialisasi skema & data awal
│   ├── sockets/            # Autentikasi Socket.IO & handler chat realtime
│   ├── utils/              # Kalkulasi jadwal/status harian, GPS Haversine, storage, audit, token
│   └── server.js           # Entry point Express + Socket.IO
├── frontend/
│   ├── src/
│   │   ├── components/     # Layout (User/Admin), Sidebar, Chart, komponen Absensi & UI
│   │   ├── hooks/          # Custom hooks (attendance, camera, geolocation, chart, animasi baris)
│   │   ├── lib/            # HTTP client (api.js), Socket.IO client, auth, format, schemas Zod
│   │   └── pages/          # Halaman Login, Legal, portal User, dan portal Admin
│   ├── vercel.json         # Rewrite SPA untuk deploy di Vercel
│   └── vite.config.js
├── absensi_qr_schema.sql   # Skema database MySQL lengkap
└── README.md
```

---

## Konfigurasi Environment Variable

Semua konfigurasi lingkungan diambil dari environment variable (tanpa fallback hardcode).

### Backend (`backend/.env`)
```env
PORT=3200
APP_URL=http://localhost:5173
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_db_password
DB_NAME=absensi_qr

SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your_supabase_service_role_key
SUPABASE_BUCKET=absensi-foto

JWT_SECRET=your_strong_jwt_secret
JWT_EXPIRES_IN=7d
```

> Untuk produksi, isi `APP_URL` dengan URL domain frontend (tanpa `/` di akhir; mendukung beberapa origin dipisahkan koma) dan set `NODE_ENV=production`.

### Frontend (`frontend/.env`)
```env
VITE_API_BASE_URL=http://localhost:3200
```

> Untuk produksi lintas domain (mis. Frontend di Vercel & Backend di Render/Railway), isi `VITE_API_BASE_URL` dengan URL domain backend produksi (tanpa `/api` dan tanpa `/` di akhir).

---

## Menjalankan Proyek Secara Lokal

### 1. Database & Seed Awal
Impor `absensi_qr_schema.sql` ke MySQL, atau jalankan script seed setelah mengisi `backend/.env`:
```bash
cd backend
npm install
npm run seed
```

### 2. Jalankan Backend
```bash
cd backend
npm run dev
```

### 3. Jalankan Frontend
```bash
cd frontend
npm install
npm run dev
```

### Perintah Verifikasi Frontend
```bash
cd frontend
npm run lint     # Oxlint (termasuk no-undef, react/jsx-no-undef, rules-of-hooks)
npm run build    # Production build Vite ke folder dist/
```

---

## Akun Uji Coba

- **Admin**:
  - NIP / Email: `admin@absensi.com`
  - Password: `admin123`
  - Role: `admin`
- **Karyawan**:
  - NIP / Email: `andi.pratama@perusahaan.co.id`
  - Password: `user1234`
  - Role: `user`

---

## Panduan Singkat Deploy

1. **Backend (Render / Railway / VPS)**:
   - Root directory: `backend`
   - Build command: `npm install`
   - Start command: `npm start`
   - Pastikan seluruh variabel environment backend terisi dan `APP_URL` mengarah ke domain frontend produksi.
2. **Frontend (Vercel)**:
   - Root directory: `frontend`
   - Framework preset: `Vite` (Build: `npm run build`, Output: `dist`)
   - Tambahkan environment variable `VITE_API_BASE_URL` mengarah ke domain backend produksi.
   - File `frontend/vercel.json` sudah tersedia untuk menangani *SPA client-side routing*.
