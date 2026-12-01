# AbsensiQR

Sistem presensi karyawan berbasis **QR Code** dan **GPS** dengan antarmuka web modern untuk Admin dan Karyawan, dilengkapi pemantauan realtime via Socket.IO.

## Fitur Utama

- **Autentikasi & Role Guard**: Login menggunakan NIP atau email dengan JWT, validasi Zod, dan proteksi rute berdasarkan role (`admin` / `user`).
- **Dashboard Admin Realtime**:
  - Kontrol buka/tutup sesi absensi per lokasi lengkap dengan hitung mundur otomatis.
  - Ringkasan statistik harian (*Terjadwal*, *Hadir*, *Terlambat*, *Izin & Sakit*, *Belum Absen*).
  - Daftar presensi masuk realtime dan aksi cepat **Absen Manual** serta **Tandai Izin/Sakit** (dengan lampiran).
- **Rekap Absensi & Ekspor**: Filter presensi detail, ringkasan bulanan per karyawan, koreksi status, serta ekspor laporan.
- **Manajemen User & Jadwal**: CRUD karyawan, pengaturan hari kerja, shift default, pengecualian jadwal (*libur/masuk*), dan tukar jadwal.
- **Lokasi & QR Code**: Pengaturan titik koordinat GPS, radius toleransi, pembuatan ulang token QR, dan lembar cetak QR.
- **Pengaturan Shift, Hari Libur & Umum**: Konfigurasi jam kerja, toleransi keterlambatan, daftar hari libur nasional/perusahaan, dan parameter sistem.
- **Chat Karyawan Realtime**: Percakapan dua arah antara Admin dan Karyawan dengan lampiran file dan indikator pesan belum dibaca.

## Teknologi

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, TanStack Query, React Hook Form + Zod, GSAP + ScrollTrigger, Lenis, Socket.IO Client, Lucide Icons.
- **Backend**: Node.js, Express, MySQL (`mysql2`), JWT, bcryptjs, Multer, Socket.IO, Supabase Storage.

## Struktur Direktori

```text
Absensi-QR/
├── backend/                # REST API, Socket.IO server, controller, middleware, & seed scripts
├── frontend/               # Aplikasi React + Vite
├── absensi_qr_schema.sql   # Skema database MySQL
└── README.md
```

## Menjalankan Proyek Secara Lokal

### 1. Database
Impor file `absensi_qr_schema.sql` ke MySQL Anda.

### 2. Backend
```bash
cd backend
npm install
# Sesuaikan konfigurasi .env (DB, JWT_SECRET, PORT, dll.)
npm run dev
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

Aplikasi frontend berjalan di `http://localhost:5173` dan backend di `http://localhost:3200`.
