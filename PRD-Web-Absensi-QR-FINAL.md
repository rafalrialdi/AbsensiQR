# PRD: Web Absensi Berbasis Scan QR

Versi Final · diperbarui 29 November 2026 · Status: Final · Stack: React.js + Vite, Express.js + nodemon, MySQL (Railway), Supabase Storage (bucket privat)

## 1. Ringkasan

Aplikasi web absensi karyawan. Karyawan absen dengan **foto di lokasi kerja + scan QR statis + validasi GPS**. Admin membuka dan menutup sesi absen secara manual, mengelola karyawan, jadwal, dan laporan. Karyawan dan admin berkomunikasi lewat chat realtime (WebSocket) untuk izin, sakit, dan kendala absen.

QR dicetak dan ditempel di lokasi, isinya hanya **kode acak**. Keamanan tidak bergantung pada QR saja, tetapi pada gabungan: sesi absen yang dibuka admin, radius GPS, foto langsung dari kamera dalam halaman, dan login akun.

## 2. Tujuan dan non-tujuan

**Tujuan**
- Karyawan bisa absen dalam kurang dari 1 menit dari HP.
- Admin punya kendali penuh atas kapan absen dibuka dan ditutup.
- Rekap harian dan bulanan otomatis, bisa diekspor.
- Semua koreksi manual tercatat (audit).

**Non-tujuan (versi 1)**
- Absen pulang (hanya satu absen per hari, tidak ada scan kedua).
- Registrasi mandiri dan lupa password mandiri (semua lewat admin).
- Aplikasi native; cukup web responsif (mobile first untuk sisi user).
- Penggajian, pengajuan cuti berjenjang, dan multi-role admin (super admin).
- Jenis ketidakhadiran selain Izin dan Sakit (misalnya Cuti).
- Hapus permanen akun karyawan (akun hanya dinonaktifkan).
- Deteksi fake GPS tingkat lanjut (hanya mitigasi: audit koordinat dan foto).

## 3. Peran pengguna

| Peran | Kemampuan |
|---|---|
| **User (karyawan)** | Login, absen, melihat riwayat absen sendiri per tanggal, chat dengan admin, ganti foto profil dan password |
| **Admin** | Semua fitur admin. Boleh membuka halaman user lewat dropdown profil di sidebar ("Halaman User"). **Admin yang jadwal kerjanya diisi ikut absen seperti karyawan**; admin tanpa jadwal tidak ikut absen dan tidak dihitung di Dashboard maupun Rekap. Menu Chat Admin di halaman user disembunyikan untuk admin (admin memakai halaman Chat sendiri). Semua admin melihat semua percakapan |

## 4. Stack dan arsitektur

**Frontend**: React.js + Vite, React Router, Socket.IO client, `html5-qrcode` (scan QR), `react-day-picker` + `date-fns` (kalender bulanan), fetch. Responsif, dan lain lain desktop dan mobile first.

**Backend**: Express.js (dijalankan dengan nodemon saat development), Socket.IO, `multer` (upload, penyimpanan memori lalu diteruskan ke Supabase), `sharp` (resize dan hapus EXIF), `bcrypt` atau `argon2`, `helmet`, `express-rate-limit`, `express validator` (validasi), `qrcode` (generate QR), `exceljs` (ekspor Excel), `csv-stringify` (ekspor CSV), ClamAV lewat `clamscan` atau `clamdjs` (pemindaian virus lampiran), `dayjs` + plugin timezone. jsonwebtoken(token)

**Database**: **MySQL 8 di Railway** (InnoDB, utf8mb4). Skema acuan: file `absensi_qr_schema.sql` (11 tabel) dan ERD pada `ERD-Web-Absensi-QR.pdf`, diimpor ke database bawaan Railway. Koneksi dari Express lewat connection URL dari Railway (disimpan di environment variable), dengan zona waktu koneksi diatur ke UTC (`+00:00`). ORM (Prisma atau Sequelize) dipilih saat implementasi.

**Penyimpanan file**: **Supabase Storage** dengan satu bucket **privat** (`absensi-foto`), diakses lewat `@supabase/supabase-js`. Semua unggahan lewat server Express (bukan langsung dari browser) memakai **service role key** yang hanya ada di environment variable server, tidak pernah dikirim ke klien. Tidak ada folder unggahan di server. Untuk menampilkan file, server membuat **signed URL berumur 10 menit (600 detik)** dari path yang tersimpan; klien tidak pernah mengakses bucket langsung. Aturan akses ada di bagian 10.

**Environment variable utama**: URL koneksi MySQL Railway, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET`, dan alamat layanan ClamAV.

**Autentikasi**: JWT di  dipakai juga saat handshake Socket.IO. jadi setiap user punya roomnya masing masing 

**Arsitektur**: SPA React memanggil REST API Express untuk data dan upload, dan memakai WebSocket hanya untuk event realtime (pesan baru, badge, absen masuk, status sesi).

**Pengembangan lokal**
- Vite dev proxy meneruskan `/api` dan `/socket.io` ke Express, jadi satu origin dan tidak ada masalah CORS.
- Kamera dan GPS butuh HTTPS. `localhost` di laptop boleh, tetapi tes dari HP wajib lewat tunnel (ngrok atau cloudflared) yang mendukung `wss://`.
- Produksi wajib HTTPS dan server Node yang berjalan terus (bukan serverless).

**Struktur proyek (saran)**

```
absensi/
  client/   (React + Vite)  src/pages/user, src/pages/admin, src/components, src/lib/socket.js
  server/   (Express)       src/routes, controllers, services (termasuk storage.js untuk Supabase), middleware, sockets, utils
```

## 5. Aturan bisnis inti

### 5.1 Pengaturan sistem (tabel `settings`)

| Kunci | Default | Keterangan |
|---|---|---|
| `durasi_sesi_menit` | 180 | Sesi absen hangus otomatis setelah durasi ini |
| `gps_accuracy_max_m` | 100 | Tolak absen jika accuracy GPS lebih buruk dari ini |
| `zona_waktu` | Asia/Jakarta | Dasar penentuan "hari ini" |
| `foto_maks_mb` | 5 | Ukuran maksimal foto absen (setelah kompres klien) |
| `nama_admin_chat` | Admin AbsensiQR | Nama tetap admin yang dilihat user di Chat Admin, siapa pun admin yang membalas |
| `foto_admin_chat` | (kosong) | Foto tetap admin yang dilihat user di Chat Admin. Jika kosong, dipakai avatar standar |

**Rentang yang diizinkan** (dicek di server, bukan hanya di form; di luar rentang perubahan tidak disimpan, nilai lama tetap dipakai, dan pesan kesalahan menyebut rentang yang benar):

| Pengaturan | Rentang |
|---|---|
| `durasi_sesi_menit` | 15 sampai 720 menit |
| `gps_accuracy_max_m` | 10 sampai 500 meter |
| `foto_maks_mb` | 1 sampai 10 MB |
| `nama_admin_chat` | 1 sampai 40 karakter, tidak boleh kosong |
| `foto_admin_chat` | JPG, PNG, atau WebP, maksimal 2 MB |
| `zona_waktu` | Hanya pilihan dari daftar (Asia/Jakarta, Asia/Makassar, Asia/Jayapura) |

### 5.2 Sesi absen
- Admin menekan **Buka Absen** (membuat record `attendance_sessions`) dan **Tutup Absen**.
- Sesi **terbuka** jika `aktif = true` **dan** `sekarang <= dibuka_pada + durasi_sesi_menit`. Tidak memakai cron.
- Satu fungsi `sesiTerbuka(lokasi)` dipakai di validasi scan, indikator sidebar, dan tombol Buka/Tutup.
- Hanya satu sesi aktif per lokasi. Jika record lama masih `aktif = true` tetapi sudah hangus, tombol Buka menutupnya dulu lalu membuat sesi baru.

### 5.3 QR statis
- Satu QR per lokasi, isinya **kode acak** (`locations.kode_qr`, unique, minimal 12 karakter, dibuat dengan `crypto.randomBytes`).
- Server yang memvalidasi (`WHERE kode_qr = ?`). Tidak ada kode yang disimpan di aplikasi user.
- **Buat Ulang Kode** menimpa `kode_qr`, QR lama langsung tidak valid.
- `kode_qr` hanya tampil di halaman admin Lokasi dan QR, tidak pernah dikirim ke user.

### 5.4 Validasi GPS
- Klien mengirim `latitude`, `longitude`, `accuracy` dari Geolocation API (`enableHighAccuracy: true`, timeout 10-15 detik).
- Server menghitung jarak ke lokasi dengan **Haversine**. Tolak jika `accuracy > gps_accuracy_max_m` atau `jarak > radius_meter`.
- Radius disarankan 50-100 m. Koordinat disimpan untuk audit.

### 5.5 Jadwal dan hari libur

Untuk user dan tanggal tertentu, "terjadwal" ditentukan berurutan (yang paling spesifik menang):
1. Ada `schedule_exceptions` untuk user itu di tanggal itu: `masuk` = terjadwal, `libur` = tidak terjadwal.
2. Tanggal ada di `holidays` (global): tidak terjadwal.
3. Selain itu, ikuti pola `users.hari_kerja` (angka ISO: 1 = Senin ... 7 = Minggu).

Pengecualian `libur` dipakai untuk hari yang tidak dihitung sebagai kewajiban masuk (termasuk hari yang diganti saat tukar jadwal). **Izin dan sakit bukan libur**, dicatat lewat absen manual agar tetap muncul di rekap.

### 5.6 Penentuan status harian (satu fungsi: `statusHarian(user, tanggal)`)
1. Tanggal < `tanggal_mulai` atau > `tanggal_berhenti`: **tidak dihitung**.
2. Ada record di `attendances`: pakai statusnya (Hadir, Terlambat, Izin, Sakit).
3. Terjadwal tanpa record: **Belum absen** (hari ini), **Alpha** (tanggal lampau), kosong (tanggal depan).
4. Tidak terjadwal: **Libur**.

Status yang **disimpan**: Hadir, Terlambat, Izin, Sakit. Jenis ketidakhadiran **hanya Izin dan Sakit** (tanpa Cuti). Status yang **dihitung saat ditampilkan**: Alpha, Belum absen, Libur. Fungsi ini dipakai di halaman user, dashboard, "Belum absen", rekap Level 1 dan 2, dan validasi scan, supaya hasilnya konsisten.

**Peserta absen**: akun aktif (role user atau admin) yang memiliki jadwal kerja (`tanggal_mulai` dan `hari_kerja` terisi). Admin dengan jadwal kosong tidak dihitung di mana pun.

**Hari terjadwal pada laporan**: hari terjadwal menurut aturan 5.5 **ditambah hari yang punya record absen walaupun tidak terjadwal** (misalnya setelah pola hari kerja diubah), supaya jumlah Hadir + Terlambat + Izin + Sakit + Alpha selalu sama dengan Hari terjadwal.

**Hadir atau Terlambat**: dihitung dari `waktu_scan` (waktu server) dibanding `jam_masuk + toleransi_menit` shift. Shift malam yang melewati tengah malam memakai tanggal mulai shift sebagai tanggal absen.

### 5.7 Aturan validasi submit absen (urutan di server)
1. Akun login dan aktif, dengan role user atau admin yang memiliki jadwal kerja.
2. Tanggal = hari ini menurut waktu server (klien tidak menentukan tanggal).
3. `kode_qr` cocok dengan lokasi aktif.
4. Sesi absen lokasi itu terbuka.
5. User **terjadwal** hari ini (jika tidak: "Kamu tidak dijadwalkan masuk hari ini. Hubungi admin.").
6. GPS lolos (accuracy dan radius).
7. Belum ada record hari ini (unique `user_id + tanggal`).
8. Simpan foto dan data, hitung status, siarkan event `attendance:new` ke admin.

Setiap kegagalan mengembalikan pesan spesifik dan kode error yang konsisten.

## 6. Halaman User

Navbar user (semua halaman setelah login): kiri **Absensi** dan **Chat Admin** (badge belum dibaca), kanan **[foto] Nama** dengan dropdown **Setting** dan **Logout**. Dropdown dibuka dengan klik (hover tambahan di desktop), tutup saat klik di luar atau Esc. Tanpa foto profil, tampilkan avatar inisial. Untuk admin yang membuka halaman user: menu Chat Admin disembunyikan, dan dropdown profil memuat tautan **"Kembali ke Admin"**.

### 6.1 Login (`/login`)

**Tujuan**: masuk ke aplikasi.

**Komponen**: NIP/email, password, tombol Masuk, teks "Lupa password? Hubungi admin."

**Perilaku**
- Berhasil: user diarahkan ke `/absensi`, admin ke `/admin`. Jika `wajib_ganti_password = true`, arahkan ke `/setting` dan blok halaman lain sampai password diganti.
- Gagal: pesan umum ("NIP/email atau password salah"), tanpa membocorkan mana yang salah.
- Akun `aktif = false` tidak bisa login.
- Rate limit percobaan login per IP dan per akun.

**Kriteria penerimaan**
- Sesi tersimpan di cookie httpOnly dan WebSocket tersambung setelah login.
- Mengakses halaman user tanpa login mengarah ke `/login`.

### 6.2 Absensi (`/absensi`)

**Tujuan**: absen hari ini dan melihat data absen per tanggal.

**Komponen umum**
- **Pemilih tanggal**: tombol tanggal di tengah dengan panah kiri/kanan di sampingnya (pindah satu hari), default hari ini. Menekan tombol tanggal membuka **kalender bulanan** (lihat 6.2.1).
- Teks tetap: *"Izin/sakit? Hubungi admin lewat Chat Admin."*
- Tombol **"Ada kendala? Hubungi admin"**: membuka `/chat` dengan kolom ketik terisi template ("Halo admin, saya ada kendala absen tanggal [tanggal] (shift [shift])."), boleh diedit sebelum dikirim.

**Kondisi tampilan** (ditentukan server lewat `GET /api/attendance/day?tanggal=`, berdasarkan `statusHarian`):

| Kondisi | Tampilan |
|---|---|
| Hari ini, terjadwal, belum ada record | Status **Belum Absen** + form absen |
| Ada record (tanggal apa pun) | **Kartu absensi**: foto profil, nama, waktu absen, tanggal, status, foto lokasi kerja |
| Tanggal lampau tanpa record, terjadwal | "Alpha" (hanya lihat) |
| Tidak terjadwal | "Libur, tidak ada jadwal" |
| Tanggal depan | Form nonaktif, "Belum dapat absen" |
| Sebelum `tanggal_mulai` | "Belum masuk masa kerja" |
| Admin tanpa jadwal kerja | "Kamu tidak memiliki jadwal kerja" |

**6.2.1 Kalender bulanan**

Saat tombol tanggal ditekan, muncul popover berisi **kalender satu bulan penuh**. Di HP, tampilkan sebagai popover lebar atau bottom sheet agar mudah ditekan.

- **Isi**: judul bulan dan tahun dengan panah bulan sebelumnya/berikutnya, nama hari dan tanggal dalam Bahasa Indonesia, minggu dimulai hari Senin. Tanggal terpilih disorot, hari ini diberi tanda.
- **Penanda status per tanggal**: titik kecil di bawah angka tanggal (Hadir hijau, Terlambat kuning, Izin biru, Sakit ungu, Alpha merah, Libur abu-abu), lengkap dengan legenda di bawah kalender. Warna mengikuti token badge status di design system.
- **Tanpa penanda**: tanggal depan yang terjadwal, tanggal sebelum `tanggal_mulai` (tampil redup), dan tanggal setelah `tanggal_berhenti`.
- **Perilaku**: memilih tanggal menutup kalender dan memuat tampilan tanggal itu (kondisi di tabel di bawah). Tanggal depan dan tanggal tanpa record tetap bisa dipilih.
- **Data**: satu request per bulan lewat `GET /api/attendance/month?bulan=YYYY-MM`, yang mengembalikan status tiap tanggal dari fungsi `statusHarian` (satu sumber logika). Dimuat saat kalender dibuka dan saat user pindah bulan, hasil per bulan disimpan sementara di klien. **Dilarang satu request per tanggal.**
- **Sinkronisasi**: setelah absen berhasil, penanda bulan berjalan diperbarui.
- **Implementasi**: `react-day-picker` dengan locale `id`, penanda lewat `modifiers`, gaya mengikuti design system.

**Form absen (hanya hari ini)**
1. **Foto lokasi**: hanya dari **kamera di dalam halaman** (`getUserMedia`): kamera tampil di halaman, tombol "Ambil foto" menangkap gambar dari video, lalu preview dengan tombol "Ulangi". **Tidak ada pilihan galeri atau file, dan tidak ada cadangan `<input capture>`.** Foto dikompres di klien sebelum dikirim.
   - **Izin kamera ditolak (atau kamera tidak ada/rusak)**: foto tidak bisa diambil, tombol "Scan QR untuk Kirim" tetap nonaktif, dan user tidak bisa absen sendiri. Tampilkan pesan jelas beserta cara mengaktifkan izin kamera (langkah untuk Chrome Android dan Safari iOS), tombol **"Coba lagi"**, dan tombol **"Ada kendala? Hubungi admin"**.
   - **Jalan keluar**: admin membuat **absen manual** (catatan alasan wajib) untuk user yang kameranya bermasalah.
   - **Browser di dalam aplikasi lain** (misalnya tautan dari WhatsApp atau Instagram) bisa memblokir kamera: tampilkan petunjuk "Buka di Chrome atau Safari".
   - Izin kamera yang sama dipakai untuk foto dan scan QR, jadi tidak diminta ulang jika browser menyimpannya.
2. **Shift**: dropdown, terisi otomatis dari `shift_default` user.
3. **Tombol "Scan QR untuk Kirim"**: nonaktif sampai foto dan shift terisi.

**Alur kirim**
1. Tombol ditekan: kamera scan terbuka, izin lokasi diminta, GPS mulai diambil di latar belakang.
2. QR terbaca: scanner **dihentikan**, lalu **satu request multipart** berisi kode QR, foto, shift, latitude, longitude, accuracy.
3. Tombol dan scanner dikunci selama request (cegah double submit), tampilkan loading.
4. Berhasil: halaman berubah menjadi kartu absensi. Gagal: tampilkan pesan spesifik, **foto tetap tersimpan** di halaman agar user cukup scan ulang.

**Pesan error yang harus ada**: Absen belum dibuka / sudah ditutup · QR tidak valid ("QR mungkin sudah diganti. Hubungi admin.") · Di luar radius lokasi · Sinyal GPS lemah · Izin lokasi atau kamera ditolak (sertakan cara mengaktifkan; tanpa izin kamera user tidak bisa absen sendiri) · Sudah absen hari ini · Tidak dijadwalkan masuk hari ini. Pesan error absen menyertakan tombol "Ada kendala? Hubungi admin".

**Kriteria penerimaan**
- Server menolak submit tanggal selain hari ini, apa pun yang dikirim klien.
- Dua submit bersamaan hanya menghasilkan satu record.
- Foto lokasi hanya bisa berasal dari kamera di dalam halaman. Tidak ada kontrol pilih file di halaman absen.
- Saat izin kamera ditolak, tombol scan tetap nonaktif, pesan dan cara mengaktifkan izin tampil, dan user bisa menghubungi admin.
- Halaman tetap benar saat kamera atau GPS ditolak.
- Menekan tombol tanggal membuka kalender sebulan penuh, tanpa harus memakai panah.
- Penanda di kalender sama dengan status yang tampil saat tanggal itu dibuka (keduanya dari `statusHarian`).
- Pindah bulan di kalender hanya memicu satu request untuk bulan itu.

### 6.3 Chat Admin (`/chat`)

**Tujuan**: user berkomunikasi dengan admin (izin, sakit, kendala absen).

**Komponen**: daftar pesan (bubble, foto profil, waktu), bar input berisi **tombol lampirkan file** (ikon klip), **tombol kamera** (ambil foto langsung), kolom ketik "Tulis pesan untuk Admin...", dan tombol kirim, serta indikator status pesan (mengirim, terkirim, gagal). Aturan kamera dalam halaman hanya berlaku untuk foto absen, bukan untuk chat.

**Perilaku**
- Satu user = satu percakapan (`conversations.user_id` unique). Langsung tampil ruang chat, tanpa daftar kontak.
- **Identitas admin tetap**: semua balasan admin tampil dengan nama `settings.nama_admin_chat` (default "Admin AbsensiQR") dan foto tetap dari `settings.foto_admin_chat` (avatar standar jika belum diunggah), apa pun admin yang membalas. Nama dan `pengirim_id` admin yang sebenarnya **tidak pernah dikirim ke user**, baik lewat REST maupun WebSocket (menyembunyikannya hanya di tampilan tidak cukup).
- Riwayat dimuat lewat HTTP (30-50 pesan terakhir) **setiap kali halaman Chat dibuka**, "muat lebih lama" saat scroll ke atas.
- Pesan baru lewat WebSocket. Saat membuka halaman, pesan admin ditandai terbaca (`message:read`) dan badge navbar di-reset.
- **Lampiran**: gambar dan dokumen, **maksimal 10 MB per file**, satu lampiran per pesan (boleh disertai teks).
  - Gambar: jpg, png, webp. Dokumen: pdf, doc, docx, xls, xlsx, ppt, pptx, txt, csv.
  - Jenis lain (executable, skrip, HTML, SVG, arsip seperti zip) ditolak dengan pesan jelas, termasuk saat ekstensinya sengaja diganti: server memeriksa **isi file**, bukan hanya ekstensi.
  - Tampilan di bubble: gambar sebagai miniatur yang bisa dibuka besar; dokumen sebagai kartu file (ikon jenis, nama asli, ukuran) dengan tombol unduh.
  - Saat mengunggah: tampilkan progres, bisa dibatalkan, dan jika melebihi 10 MB tampilkan pesan sebelum unggah dimulai.
  - **Pemindaian virus**: setiap lampiran (chat dan absen manual) dipindai dengan ClamAV setelah lolos validasi jenis dan ukuran, **sebelum disimpan**. File yang terdeteksi berbahaya ditolak dengan pesan "File terdeteksi berbahaya dan tidak dapat dikirim", dan kejadiannya dicatat di log server. Jika layanan pemindai tidak tersedia atau melewati batas waktu (sekitar 15 detik), unggahan **ditolak** dengan pesan "Pemindaian file belum tersedia, coba lagi sebentar lagi" (gagal aman, file tidak disimpan tanpa dipindai). Foto absen dan foto profil tidak perlu dipindai karena diproses ulang (resize dan hapus EXIF).
  - File disimpan di **bucket privat** Supabase dengan path acak (`jenis/tahun/bulan/uuid.ext`); nama asli, jenis, dan ukuran disimpan terpisah di database. File dibuka lewat **signed URL berumur 10 menit**; dokumen diunduh dengan signed URL berparameter `download` (header attachment). Jenis konten ditetapkan server dari hasil deteksi isi file, bukan dari klien. Jenis berbahaya (HTML, SVG, skrip) sudah ditolak, sehingga tidak ada konten aktif yang bisa dirender.
- Pengiriman pesan dengan konfirmasi (`client_id` dan ack), pengiriman ulang, serta pemulihan setelah koneksi putus mengikuti aturan di **bagian 9.1**.

**Kriteria penerimaan**
- Badge belum dibaca muncul di semua halaman user (koneksi WebSocket dibuka sejak login dan tidak diputus saat berpindah halaman).
- Pesan yang dikirim saat koneksi putus tidak hilang diam-diam: terkirim otomatis setelah koneksi pulih, atau tampil "Gagal" dengan tombol "Kirim ulang".
- Pengiriman ulang tidak membuat pesan ganda (`client_id` unik per percakapan).
- Setelah koneksi pulih saat halaman Chat terbuka, pesan yang terlewat muncul tanpa user keluar-masuk halaman.
- User tidak bisa membaca atau mengirim ke percakapan user lain (identitas dari token, bukan dari klien).
- Lampiran gambar dan dokumen sampai 10 MB terkirim dan tampil/unduh benar; file di atas 10 MB atau jenis yang tidak didukung ditolak, termasuk file berbahaya dengan ekstensi palsu.
- Respons API dan event `message:new` untuk user tidak memuat `pengirim_id` maupun nama admin asli, hanya nama dari `nama_admin_chat` dan foto dari `foto_admin_chat` (atau avatar standar). Foto profil asli admin tidak pernah dikirim ke user.
- Isi pesan di-escape (anti XSS), panjang maksimal 2.000 karakter.

### 6.4 Setting (`/setting`)

**Tujuan**: melihat profil dan mengubah dua hal saja: foto profil dan password.

**Bagian A: Informasi profil (read-only)**. Semua data diisi dan diubah hanya oleh admin; server **tidak menyediakan endpoint** untuk mengubahnya oleh user.

| Kelompok | Data yang ditampilkan |
|---|---|
| **Header** | Foto profil, nama, jabatan, Nomor Induk Karyawan (NIK), indikator status akun (Aktif) |
| **Identitas** | NIP/email (ID login), Nomor Induk Karyawan (NIK) |
| **Informasi pekerjaan** | Departemen, penempatan, atasan langsung, lokasi kerja, tanggal mulai kerja |
| **Jadwal kerja** | Hari kerja (misalnya Senin-Sabtu), shift default beserta jam masuk dan pulang |

Data yang kosong ditampilkan sebagai "-". Bagian B (ganti foto) dan C (ganti password) tetap satu-satunya yang bisa diubah user.

**Bagian B: Ganti foto profil**
- Pilih dari galeri atau kamera, preview sebelum simpan.
- Server: validasi tipe file dari isi (jpg/png/webp), maksimal 2 MB, nama file diacak (UUID), resize (misalnya 400x400), hapus EXIF, unggah ke bucket Supabase, lalu hapus file lama dari bucket.
- Foto baru langsung tampil di navbar, kartu absensi, dan chat.

**Bagian C: Ganti password**
- Kolom: password lama, password baru, konfirmasi.
- Aturan: password lama harus cocok, baru minimal 8 karakter dan berbeda dari yang lama, konfirmasi sama.
- Setelah berhasil: `wajib_ganti_password = false`, `token_version` naik (sesi di perangkat lain berakhir), sesi perangkat ini diperbarui.
- Rate limit untuk password lama yang salah (misalnya 5 kali per beberapa menit).

**Mode ganti password wajib**: jika `wajib_ganti_password = true`, hanya halaman ini yang bisa dibuka, dengan banner "Ganti password awal sebelum melanjutkan".

### 6.5 Logout

Tombol di dropdown memanggil `POST /api/auth/logout`: cookie dihapus, WebSocket ditutup, kembali ke `/login`. Di sisi admin, tombol yang sama bernama "Keluar" di dropdown profil sidebar.

## 7. Halaman Admin

### 7.1 Layout admin (sidebar)
- **Sidebar kiri** (±240 px): logo, menu **Dashboard, Rekap Absensi, Manajemen User, Chat** (badge), grup **Pengaturan** (hanya label grup, bukan halaman: Lokasi dan QR, Shift, Hari Libur, Umum), dan **kartu profil** di paling bawah (foto, nama, "Admin"). **Tidak ada indikator status sesi absen di sidebar**; status sesi hanya tampil di Dashboard.
- **Dropdown profil**: kartu profil di sidebar dibuka dengan klik dan membuka menu ke atas berisi **"Halaman User"** (membuka halaman user: Absensi dan Setting, tempat admin mengganti foto dan password) dan **"Keluar"**. Tidak ada dropdown profil di top bar.
- **Topbar**: hanya tombol hamburger (mobile) dan judul halaman.
- Desktop (≥1024 px): sidebar selalu tampil, bisa di-collapse menjadi ikon (pilihan diingat). Tablet/HP: drawer dari kiri.
- Menu aktif di-highlight (termasuk sub-halaman). Saat membuka Chat, sidebar otomatis collapse.
- Satu `AdminLayout` bersama. **Koneksi WebSocket dibuka di layout**, bukan per halaman.
- Semua route `/admin/*` dilindungi middleware role admin **di server**. Menu hanya tampilan.
- Admin boleh membuka halaman user lewat "Halaman User", sedangkan user biasa tidak bisa membuka `/admin/*`. Endpoint chat user menolak role admin.

### 7.2 Dashboard (`/admin`)

**A. Kontrol sesi absen**
- Indikator besar "Absen DIBUKA" (jam dibuka, hitung mundur sisa waktu) atau "Absen DITUTUP".
- Satu tombol **Buka Absen** atau **Tutup Absen** (dengan konfirmasi saat menutup). Buka dinonaktifkan jika sudah ada sesi terbuka.
- Hitung mundur di klien, event `session:updated` menyinkronkan semua admin, termasuk saat sesi hangus.
- Keadaan ditutup: badge abu-abu "Absen DITUTUP", keterangan "Terakhir ditutup [jam] oleh [nama]" atau "Ditutup otomatis [jam]", tanpa hitung mundur, dan tombol **Buka Absen** di posisi yang sama.

**B. Kartu ringkasan hari ini**: total user terjadwal hari ini, Hadir, Terlambat, Izin/Sakit, Belum absen.

**C. Daftar absen masuk hari ini**: nama, waktu, status, foto kecil. Update realtime lewat `attendance:new`. Klik baris membuka detail.

**D. Daftar belum absen**: akun peserta absen yang **terjadwal hari ini** dan belum punya record. Dilengkapi **pagination** (panah sebelumnya/berikutnya dan nomor halaman, tampil juga jika hanya satu halaman dengan panah nonaktif). Tiap baris punya tombol **Absen manual** dan **Tandai Izin/Sakit** (modal di 7.4.4).

**Kriteria penerimaan**: angka dashboard memakai fungsi `statusHarian`; akun nonaktif, admin tanpa jadwal, belum mulai kerja, dan libur tidak dihitung.

### 7.3 Rekap Absensi (`/admin/rekap`)

Dua tab.

**Tab 1: Detail (Level 1)**
- Filter: rentang tanggal, user, shift, status.
- Tabel: tanggal, nama, shift, waktu, status, jarak ke lokasi, sumber (scan/manual). Pagination di server.
- Klik baris membuka detail: foto lokasi besar, foto profil, koordinat (tautan peta), accuracy, catatan, lampiran, pembuat (jika manual).
- Tombol **Ekspor** mengikuti filter aktif. Saat ditekan, admin **memilih format**: **Excel (.xlsx)** atau **CSV (.csv)**. Kolom file sama dengan tabel di layar. CSV memakai UTF-8 dengan BOM dan pemisah koma agar terbuka benar di Excel. Tombol dinonaktifkan jika hasil kosong.

**Tab 2: Ringkasan bulanan (Level 2)**
- Pilih bulan. Tabel per karyawan: **Hari terjadwal, Hadir, Terlambat, Izin, Sakit, Alpha**. Hari terjadwal mengikuti aturan 5.6 (hari yang punya record ikut dihitung), sehingga jumlah kolom selalu sama dengan Hari terjadwal.
- Alpha dihitung hanya dari hari terjadwal yang sudah lewat (sampai kemarin) tanpa record, dari `tanggal_mulai` user. Libur tidak masuk kolom mana pun.
- Keterangan "Data per tanggal [kemarin]" untuk bulan berjalan. Tombol **Ekspor** dengan pilihan format yang sama (Excel .xlsx atau CSV .csv); kolom file sama dengan tabel ringkasan.
- Kasus data sedikit: tampil "Belum ada data" jika kosong, tidak ada pembagian dengan nol pada persentase.

### 7.4 Manajemen User (`/admin/users`)

**7.4.1 Daftar**: tabel nama, NIP/email, role (badge), shift default, status aktif. Pencarian, filter role (Semua/User/Admin) dan status, pagination, tombol **Tambah User**.

**7.4.2 Form tambah/edit**
- Field: nama, NIP/email (unique), **Role (User/Admin)**, foto (opsional), password awal. Data profil (opsional, teks bebas): **Nomor Induk Karyawan (NIK)** (unique jika diisi, placeholder "Contoh: KRY-2024-0891"; ini nomor induk karyawan, bukan nomor KTP), **jabatan**, **departemen**, **penempatan**, **atasan langsung**.
- Kartu **Jadwal kerja**: **tanggal mulai kerja**, **hari kerja** (centang Senin-Minggu), **shift default**, tanggal berhenti (opsional). Wajib untuk Role = User. Untuk Role = Admin bersifat opsional: jika dikosongkan, admin tidak ikut absen; jika diisi, admin ikut absen seperti karyawan (helper: "Isi jadwal kerja jika admin ini ikut absen").
- Akun baru: `wajib_ganti_password = true`.
- Hanya admin yang boleh membuat admin (dicek di server).
- Peringatan pada form hari kerja: perubahan pola berlaku untuk seluruh data, termasuk tanggal lampau.

**7.4.3 Detail user**: data user, jadwal kerja, **daftar pengecualian** (tanggal, tipe Libur/Masuk, catatan, opsional `shift_id` untuk hari masuk pengganti), riwayat absen singkat.
- Tombol **Tambah pengecualian** (tanggal, tipe, catatan). Tolak jika tanggal sudah punya record absen atau duplikat.
- Form **Tukar jadwal** satu langkah: tanggal libur + tanggal ganti masuk, sistem membuat dua pengecualian sekaligus dengan catatan otomatis.

**7.4.4 Absen manual dan Izin/Sakit**

Dua tombol (di Dashboard "Belum absen", detail user, dan pintasan chat) membuka **modal yang sama** tanpa meninggalkan halaman:

| | Dari "Absen manual" | Dari "Tandai Izin/Sakit" |
|---|---|---|
| Judul modal | Absen manual | Tandai Izin/Sakit |
| Pilihan status | Hadir, Terlambat, Izin, Sakit (default Hadir) | Hanya Izin dan Sakit (default Izin) |
| Terisi otomatis | Karyawan, tanggal hari ini, shift default | Sama |

- Isian: **catatan alasan (wajib)**, **lampiran (opsional)** berupa gambar atau dokumen (jenis dan batas sama dengan lampiran chat, maksimal 10 MB), atau **"Ambil dari chat"**: membuka panel pilihan di atas modal (tanpa pindah halaman) yang hanya menampilkan lampiran yang pernah dikirim karyawan itu. File yang dipilih **disalin** menjadi lampiran absen.
- Saat **Simpan**: record dibuat dengan `sumber = manual`, `dibuat_oleh = id admin`, foto, GPS, dan `waktu_scan` kosong; dicatat di audit log. Ditolak jika karyawan sudah punya record di tanggal itu. **Sesi absen tidak perlu sedang dibuka**, dan tanggal lampau bisa dipilih.
- Efek langsung: baris pindah dari "Belum absen" ke "Absen masuk hari ini" (kolom waktu "-" dengan penanda Manual), kartu angka diperbarui, dan di halaman user tanggal itu menampilkan statusnya.
- Ubah status record yang sudah ada juga lewat modal ini. Admin lain bisa mencatat absen manual untuk admin.

**7.4.5 Aksi akun**
- **Reset password**: password sementara acak, ditampilkan **sekali**, `wajib_ganti_password = true`, `token_version` naik (semua sesi berakhir).
- **Nonaktifkan/aktifkan** (`aktif`). Tidak ada hapus permanen.
- **Ubah role**: sesi dan WebSocket akun diputus.
- Admin tidak boleh menonaktifkan atau menurunkan dirinya sendiri, dan harus tersisa minimal satu admin aktif.

Semua aksi sensitif masuk `audit_logs`.

### 7.5 Chat admin (`/admin/chat`)
- Layout dua panel: **daftar percakapan** (urut pesan terbaru, badge belum dibaca, pencarian nama) dan **ruang chat**. Di HP berupa dua layar bergantian.
- Aturan pengiriman, konfirmasi, dan pemulihan koneksi di 9.1 berlaku sama untuk admin. Setelah koneksi pulih, admin juga memuat ulang daftar percakapan beserta jumlah belum dibaca.
- Admin bergabung ke room `admins`, semua admin melihat semua percakapan. Pesan admin menyimpan `pengirim_id`, dan **sisi admin** menampilkan nama admin yang sebenarnya membalas di bubble (identitas ini hanya untuk admin; user melihat nama tetap, lihat 6.3).
- Lampiran dari user ditampilkan seperti di sisi user: gambar dibuka besar, dokumen diunduh. Keduanya bisa dipilih sebagai lampiran absen manual (tombol "Gunakan sebagai lampiran absen").
- Pintasan di header ruang chat: **Absen manual**, **Tukar jadwal**, **Reset password** untuk user itu. Masing-masing membuka modalnya tanpa meninggalkan percakapan, dengan karyawan sudah terisi. Reset password menampilkan password sementara sekali saja.
- Tombol **"Gunakan sebagai lampiran absen"** di bawah pesan berlampiran membuka modal Absen manual untuk karyawan percakapan itu, dengan lampiran sudah terpasang (file disalin). Admin memilih status dan mengisi catatan.
- Sistem tidak mengirim pesan otomatis ke user setelah absen manual atau reset password; admin menyampaikannya lewat chat.

### 7.6 Pengaturan: Lokasi dan QR (`/admin/lokasi`)
- Saat ini satu lokasi (di-seed). Form: nama, latitude, longitude, radius (meter), tombol **"Pakai lokasi saya sekarang"**, dan pratinjau peta jika memungkinkan.
- **Cetak QR**: halaman bersih berisi QR besar dan nama lokasi (CSS `@media print`, sidebar dan topbar tersembunyi).
- **Buat Ulang Kode**: konfirmasi "QR lama akan tidak valid dan harus dicetak ulang", masuk audit log.
- Dirancang siap multi-lokasi (tabel `locations`, `lokasi_id` di sesi dan absensi), tetapi CRUD lokasi ditunda sampai lokasi kedua ada.

### 7.7 Pengaturan: Shift (`/admin/shift`)
- Layout: kartu **Daftar shift** di atas (kolom Nama, Jam masuk, Jam pulang, Toleransi, Status dengan toggle Aktif/Nonaktif, dan tombol Edit; shift nonaktif redup dan berada di bawah) dan kartu form **Tambah shift / Ubah shift** di bawahnya. Tombol **Tambah shift** di kanan atas kartu daftar membuka form kosong. Jam memakai format 24 jam.
- Contoh data awal: Pagi 08:00-17:00, Siang 13:00-21:00, Malam 22:00-06:00, toleransi 10 menit. Jika jam pulang lebih kecil dari jam masuk, shift melewati tengah malam.
- **Jam pulang hanya informasi jadwal**, tidak dipakai untuk validasi karena tidak ada absen pulang (keterangan di antarmuka: "Hanya info jadwal, tidak dipakai untuk absen").
- Tidak ada hapus; shift dinonaktifkan (`aktif = false`) agar rekap lama tetap utuh dan hilang dari dropdown. Menonaktifkan memakai dialog konfirmasi; mengaktifkan kembali tanpa konfirmasi.
- **Shift tidak bisa dinonaktifkan selama masih menjadi shift default karyawan aktif.** Dialog menampilkan "Shift ini masih menjadi shift default [N] karyawan. Ganti dulu shift default mereka." dan tombol Nonaktifkan dimatikan.
- **Mengubah jam** berlaku untuk absen berikutnya; status absen yang sudah tercatat tidak berubah (catatan di form ubah: "Perubahan jam berlaku untuk absen berikutnya. Status absen yang sudah tercatat tidak berubah."). Untuk perubahan jam besar, disarankan membuat shift baru.

### 7.8 Pengaturan: Hari Libur (`/admin/hari-libur`)
- Layout seperti halaman Shift: kartu **Daftar hari libur** (filter tahun, tombol **Tambah hari libur**, kolom Tanggal, Hari, Nama, Catatan, tombol Ubah dan Hapus; tanggal mendatang di atas, tanggal lampau redup di bawah) dan kartu form **Tambah / Ubah hari libur** di bawahnya. Satu tanggal hanya bisa didaftarkan satu kali.
- **Peringatan** saat tanggal yang dipilih sudah punya absen karyawan (menampilkan jumlah absen): absen yang ada tidak dihapus dan tetap tampil dengan statusnya, dan karyawan yang tidak absen dihitung Libur, bukan Alpha. Tidak melarang: tombol "Tetap simpan".
- **Hapus** memakai dialog konfirmasi yang menjelaskan dampak: tanggal itu tidak lagi libur untuk semua karyawan, karyawan terjadwal yang tidak absen dihitung Alpha jika tanggalnya sudah lewat, dan absen yang tercatat tidak berubah.
- Teks bantuan: tanggal libur tidak dihitung Alpha dan karyawan tidak bisa scan, kecuali ada pengecualian "Masuk" per orang. Pengecualian per orang tetap di detail user dan mengalahkan libur global.

### 7.9 Pengaturan: Umum (`/admin/umum`)

Mengubah `durasi_sesi_menit`, `gps_accuracy_max_m`, `zona_waktu`, `foto_maks_mb`, `nama_admin_chat` (nama admin yang dilihat user di chat), dan `foto_admin_chat` (foto admin yang dilihat user di chat: unggah jpg/png/webp maksimal 2 MB dengan preview, tombol "Hapus foto" untuk kembali ke avatar standar; diproses sama seperti foto profil: tipe dicek dari isi file, nama diacak, resize, EXIF dihapus, file lama dihapus). Validasi rentang nilai mengikuti tabel di 5.1 (pesan kesalahan tampil di bawah field yang salah, banner "Periksa [N] isian yang belum benar", dan tombol Simpan dinonaktifkan); perubahan dicatat di audit log. Perubahan nama dan foto admin chat berlaku untuk seluruh riwayat chat karena disimpan sebagai pengaturan, bukan di tiap pesan.

## 8. Model data

| Tabel | Kolom utama |
|---|---|
| **users** | id, nama, nip_email (unique), nik (nomor induk karyawan, bukan nomor KTP; unique, nullable), jabatan, departemen, penempatan, atasan_langsung (semua nullable, teks), password_hash, role (user/admin), foto_profil, aktif, wajib_ganti_password, token_version, tanggal_mulai, tanggal_berhenti, hari_kerja (array ISO 1-7), shift_default_id, dibuat_pada, diubah_pada. Kolom jadwal boleh kosong untuk admin yang tidak ikut absen |
| **shifts** | id, nama, jam_masuk, jam_pulang, toleransi_menit, aktif |
| **locations** | id, nama, latitude, longitude, radius_meter, kode_qr (unique), aktif |
| **attendance_sessions** | id, lokasi_id, dibuka_oleh, dibuka_pada, ditutup_pada, aktif, aktif_unik (kolom turunan agar hanya satu sesi aktif per lokasi) |
| **attendances** | id, user_id, tanggal, shift_id, lokasi_id, waktu_scan (nullable), status, foto_lokasi (nullable), latitude, longitude, accuracy (nullable), jarak_meter (nullable), sumber (scan/manual), dibuat_oleh, catatan, lampiran, lampiran_nama, dibuat_pada, diubah_pada. **Unique (user_id, tanggal)** |
| **holidays** | id, tanggal (unique), nama, catatan |
| **schedule_exceptions** | id, user_id, tanggal, tipe (libur/masuk), shift_id (nullable), catatan. Unique (user_id, tanggal) |
| **conversations** | id, user_id (unique), terakhir_pesan_pada, dibuat_pada |
| **messages** | id, conversation_id, pengirim_id, pengirim_role, isi, lampiran (nama file acak), lampiran_nama (nama asli), lampiran_tipe, lampiran_ukuran, client_id (unique bersama conversation_id), dibaca_pada, dibuat_pada |
| **settings** | kunci (unique), nilai |
| **audit_logs** | id, admin_id, aksi, target_tabel, target_id, nilai_lama, nilai_baru, dibuat_pada |

Catatan: simpan semua waktu dengan zona waktu konsisten (UTC di database, konversi ke `Asia/Jakarta` saat menentukan "hari ini"). Kolom file (`foto_profil`, `foto_lokasi`, `lampiran`) menyimpan **path objek di bucket Supabase saja**, bukan URL dan tidak ada kolom URL; URL dibentuk server saat respons API dibuat.

## 9. API dan event realtime

**REST (semua di bawah `/api`)**

| Area | Endpoint (ringkas) | Akses |
|---|---|---|
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | publik / login |
| Profil | `PUT /me/password`, `PUT /me/foto` | login |
| Absensi user | `GET /attendance/day?tanggal=`, `GET /attendance/month?bulan=`, `POST /attendance` (multipart) | user |
| Chat | `GET /chat/messages?before=`, `GET /chat/messages?after=`, `POST /chat/upload` | user / admin |
| File | URL file (signed URL 10 menit) disertakan dalam respons API yang memuat foto atau lampiran (Rekap, detail absen, kartu absensi, chat, profil); untuk tombol "Lihat foto" atau "Unduh": `GET /admin/attendance/:id/foto`, `GET /chat/messages/:id/lampiran` | login (admin: semua, user: miliknya) |
| Sesi | `GET /admin/session`, `POST /admin/session/open`, `POST /admin/session/close` | admin |
| Dashboard | `GET /admin/dashboard` | admin |
| Rekap | `GET /admin/rekap`, `GET /admin/rekap/ringkasan`, `GET /admin/rekap/export?format=xlsx|csv`, `GET /admin/rekap/ringkasan/export?format=xlsx|csv` | admin |
| Absen manual | `POST /admin/attendance/manual`, `PUT /admin/attendance/:id` | admin |
| User | `GET/POST /admin/users`, `GET/PUT /admin/users/:id`, `POST /admin/users/:id/reset-password`, `POST /admin/users/:id/toggle-aktif` | admin |
| Pengecualian | `GET/POST/DELETE /admin/users/:id/exceptions`, `POST /admin/users/:id/swap` | admin |
| Pengaturan | `/admin/locations`, `/admin/locations/:id/qr`, `POST /admin/locations/:id/regenerate`, `/admin/shifts`, `/admin/holidays`, `/admin/settings` | admin |
| Chat admin | `GET /admin/conversations`, `GET /admin/conversations/:id/messages` | admin |

**Event WebSocket**

| Event | Arah | Fungsi |
|---|---|---|
| `message:send` | klien ke server | Kirim pesan beserta `client_id` (server simpan dulu, baru siarkan) |
| `message:ack` | server ke pengirim | Konfirmasi pesan tersimpan: `client_id`, ID resmi, waktu server |
| `message:new` | server ke klien | Pesan baru ke penerima |
| `message:read` | klien ke server | Tandai terbaca |
| `unread:update` | server ke klien | Perbarui badge |
| `attendance:new` | server ke admin | Absen baru masuk |
| `session:updated` | server ke admin | Sesi dibuka, ditutup, atau hangus |
| `typing` | dua arah | Indikator mengetik (opsional) |

Room: `user:{id}` per user, `admins` untuk semua admin. Identitas dan room ditentukan dari token saat handshake, bukan dari data klien. Payload `message:new` ke room user memakai identitas tetap admin (tanpa `pengirim_id`), sedangkan payload ke room `admins` memuat admin asli.

### 9.1 Pengiriman pesan dan pemulihan koneksi (chat)

**Prinsip**: WebSocket hanya jalur kabar langsung, bukan tempat penyimpanan dan tidak mengirim ulang pesan yang sudah terlewat. Pesan teks tersimpan di database MySQL, file lampiran di bucket Supabase. Data yang terlewat dipulihkan lewat HTTP.

**Koneksi**: dibuka sekali setelah login pada layout tingkat atas (user: layout setelah login, admin: `AdminLayout`) dan dipakai bersama semua halaman. Meninggalkan halaman Chat hanya melepas pendengar halaman itu (`socket.off`), **tidak memutus koneksi**; navbar atau sidebar punya pendengar sendiri untuk badge. Koneksi ditutup hanya saat logout atau sesi diakhiri paksa.

**Kirim pesan**
1. Klien membuat `client_id` unik (UUID) untuk tiap pesan, lalu langsung menampilkannya dengan status "mengirim".
2. Jika ada lampiran, unggah dulu lewat `POST /chat/upload` (HTTP, dengan progres dan tombol batal). Gagal: status "Gagal" dengan tombol "Kirim ulang". Berhasil: data lampiran ikut di pesan.
3. Klien mengirim `message:send` (`client_id`, `isi`, data lampiran).
4. Server menyimpan ke database, membalas `message:ack` (`client_id`, ID resmi, waktu server) ke pengirim, dan menyiarkan `message:new` ke penerima.
5. Saat ack diterima: status menjadi "terkirim", ID resmi tersimpan, dan `lastId` diperbarui.
6. Tanpa ack dalam sekitar 5 detik, klien mengirim ulang dengan `client_id` yang sama (maksimal 3 kali), lalu status menjadi "Gagal" dengan tombol "Kirim ulang".
7. **Anti-dobel**: `(conversation_id, client_id)` unik. Jika pesan dengan `client_id` itu sudah ada, server tidak membuat pesan baru dan hanya membalas ack untuk pesan yang sama.
8. `message:new` yang ID atau `client_id`-nya sudah ada di layar (misalnya dari tab lain milik pengirim yang sama) diabaikan.
9. **Saat offline**: pesan tampil "Menunggu koneksi" dan dikirim otomatis begitu tersambung. Antrean pesan teks yang belum terkirim disimpan di browser agar bisa dikirim jika halaman dibuka lagi. Lampiran yang belum terunggah tidak diantre (user mengunggah ulang).

**Memuat pesan** (tiga cara, tergantung kondisi)

| Kondisi | Request |
|---|---|
| Halaman Chat dibuka (state halaman sudah hilang) | `GET /chat/messages` (30-50 pesan terakhir) |
| Koneksi pulih saat halaman Chat sedang terbuka | `GET /chat/messages?after=lastId` |
| Scroll ke atas untuk riwayat lama | `GET /chat/messages?before=ID_tertua` |

- `lastId` = ID pesan terbesar yang sudah diterima klien, disimpan di memori aplikasi (state atau ref). Server tidak mengingatnya, dan localStorage tidak diperlukan karena `lastId` terisi lagi dari pesan yang dimuat saat halaman dibuka.
- Pesan yang belum punya ID resmi (belum di-ack) tidak dihitung sebagai `lastId`.
- Respons dibatasi 50 pesan. Jika masih ada sisa, ulangi sampai habis atau tampilkan "muat lebih lama". Pesan digabung menurut ID, duplikat diabaikan, urutan menurut ID.
- Server menentukan percakapan dari token, bukan dari parameter klien. Lampiran tidak ikut diambil, hanya datanya (termasuk path file); server menyertakan signed URL 10 menit hanya untuk pihak yang berhak, dan klien meminta URL baru jika sudah kedaluwarsa.

**Pemulihan saat koneksi pulih** (event `connect` ulang, Socket.IO menyambung ulang otomatis dan memasukkan klien ke room dari token). Event yang terlewat tidak dikirim ulang, jadi klien mengambil kondisi terbaru:
- Pesan yang terlewat (`after=lastId`) jika halaman Chat sedang terbuka.
- Jumlah belum dibaca untuk badge navbar atau sidebar.
- Khusus admin: daftar percakapan dan jumlah belum dibaca, data dashboard (absen masuk, belum absen, kartu angka), dan status sesi absen.
- Mengirim ulang pesan berstatus "mengirim" dengan `client_id` yang sama.

**Di luar lingkup versi 1**: notifikasi di luar aplikasi (push) saat tab atau aplikasi tertutup. Penerima baru tahu ada pesan setelah membuka aplikasi.

## 10. Kebutuhan non-fungsional

**Keamanan**
- HTTPS wajib di produksi. Cookie httpOnly + SameSite. `helmet`, CORS dibatasi.
- Hash password dengan bcrypt/argon2. Rate limit pada login, ganti password, dan submit absen.
- Semua validasi penting di server (tanggal, role, jadwal, GPS, sesi). UI hanya pelengkap.
- Validasi upload dari isi file, nama file diacak, ukuran dibatasi, EXIF dihapus.
- Lampiran chat dan absen manual: daftar jenis file yang diizinkan (allowlist), maksimal 10 MB, executable/skrip/HTML/SVG/arsip ditolak, **dipindai ClamAV sebelum disimpan (gagal aman)**, diunduh sebagai attachment dengan `nosniff`.
- **Bucket privat dan signed URL**: file (foto absen, foto profil, lampiran chat dan absen manual) tidak bisa dibuka tanpa signed URL. Server membuat signed URL **berumur 10 menit (600 detik)** setiap kali respons dibuat, setelah mengecek hak akses (admin boleh semua, user hanya miliknya); untuk banyak file sekaligus dipakai pembuatan massal (`createSignedUrls`). Frontend tidak pernah memegang path, kunci Supabase, atau membentuk URL sendiri; ia hanya memakai URL dari API (TanStack Query dengan `staleTime` sekitar 5 menit) dan meminta URL baru bila gambar gagal dimuat (`onError`). Bucket tidak memerlukan policy untuk klien; semua akses lewat server dengan service role key. Pengaturan bucket: privat, batas ukuran file 10 MB, dan jenis MIME sesuai allowlist lampiran. Gambar yang sudah tampil tidak hilang saat URL kedaluwarsa; hanya permintaan baru yang perlu URL baru.
- Escape isi chat, query terparameter (ORM), admin pertama dibuat lewat seed.
- Audit log untuk reset password, ubah role/status, absen manual, regenerate QR, ubah pengaturan.

**Penyimpanan file dan retensi**
- Pesan teks dan metadata lampiran di database MySQL (Railway); file (foto absen, foto profil, lampiran chat dan absen manual) di bucket privat Supabase dengan path acak. WebSocket tidak menyimpan apa pun.
- **Pencadangan harus mencakup dua-duanya: database MySQL di Railway dan bucket Supabase**, dan keduanya dicadangkan terpisah oleh penyedianya masing-masing atau lewat ekspor berkala. Cadangan database saja membuat riwayat chat tetap ada tetapi file-nya hilang.
- Lampiran chat yang dipakai sebagai lampiran absen **disalin** menjadi file lampiran absen, supaya tidak rusak saat file chat dibersihkan.
- Tidak ada fitur hapus pesan di versi 1. Foto dan lampiran disimpan tanpa batas waktu dan tidak ada pembersihan otomatis di versi 1 (lihat 12).

**Performa dan keandalan**
- Foto dikompres di klien (target di bawah 1 MB). Pagination di semua tabel besar.
- Indeks pada `attendances(user_id, tanggal)`, `attendances(tanggal)`, `messages(conversation_id, id)`.
- Reconnect WebSocket otomatis dengan pemulihan data yang terlewat (lihat 9.1).

**UX dan kompatibilitas**
- Sisi user mobile first (Chrome dan Safari terbaru). Sisi admin responsif untuk desktop dan tablet.
- Pesan error jelas dalam Bahasa Indonesia. Semua tombol aksi punya status loading dan mencegah double submit.

## 11. Rencana pengerjaan (fase)

| Fase | Cakupan | Hasil |
|---|---|---|
| **1. Fondasi** | Setup proyek (Vite, Express, nodemon, proxy), DB dan seed, login/logout, middleware role, layout user dan admin, Setting (foto, password), ganti password wajib | Bisa login sebagai user dan admin |
| **2. Data master** | Manajemen user (termasuk jadwal), shift, lokasi dan QR (cetak, regenerate), hari libur, pengaturan umum | Admin menyiapkan semua data |
| **3. Absensi inti** | Sesi buka/tutup, halaman absensi user (kamera, scan, GPS), validasi server, kartu absensi, ganti tanggal (panah dan kalender bulanan) | Karyawan bisa absen |
| **4. Operasional admin** | Dashboard, belum absen, absen manual dan izin/sakit, pengecualian dan tukar jadwal | Admin bisa mengoreksi data |
| **5. Chat realtime** | Socket.IO, chat user dan admin, badge, lampiran, pintasan | Komunikasi berjalan |
| **6. Laporan** | Rekap Level 1 dan 2, ekspor Excel (.xlsx) atau CSV (.csv) dengan pilihan format | Laporan siap pakai |
| **7. Hardening dan rilis** | Audit log, rate limit, pemasangan ClamAV, pengaturan bucket Supabase (privat, batas 10 MB, MIME allowlist), uji signed URL, uji di HP via HTTPS, backup database Railway dan bucket Supabase, deploy | Siap produksi |

## 12. Keputusan akhir dan batas versi 1

**Asumsi dasar**: "rect.js" dibaca sebagai React.js; foto absen hanya dari kamera dalam halaman (tanpa galeri dan tanpa cadangan), dan foto bukan pengaman mutlak, hanya bukti yang bisa diaudit; departemen, penempatan, dan atasan langsung berupa teks bebas yang diisi admin; satu role admin; tidak ada absen pulang; admin yang jadwal kerjanya diisi ikut absen, dan admin tanpa jadwal tidak ikut absen.

**Keputusan akhir**

| Topik | Keputusan |
|---|---|
| Database | MySQL 8 di Railway (InnoDB, utf8mb4). ORM dipilih saat implementasi (Prisma atau Sequelize) |
| Penyimpanan file | Supabase Storage, satu bucket **privat** (`absensi-foto`) dengan path acak (UUID). Unggahan lewat server memakai service role key. File dibuka lewat **signed URL berumur 10 menit** yang dibuat server setelah cek hak akses |
| Jenis ketidakhadiran | Hanya Izin dan Sakit |
| Format ekspor | Dua format yang dipilih admin: Excel (.xlsx) dan CSV (.csv), untuk rekap Detail maupun Ringkasan Bulanan |
| Pemindaian virus | Semua lampiran chat dan absen manual dipindai ClamAV sebelum disimpan; gagal aman |
| Foto profil | Bebas diganti user (tanpa persetujuan admin) |
| Retensi file | Foto dan lampiran disimpan tanpa batas waktu, tanpa pembersihan otomatis di versi 1; pencadangan database dan bucket wajib |
| Multi-lokasi | Versi 1 satu lokasi. Skema sudah siap banyak lokasi; keterikatan user ke lokasi ditunda sampai lokasi kedua ada |
| Pola hari kerja berubah | Berlaku untuk seluruh data, termasuk tanggal lampau (dengan peringatan di form) |
| Halaman audit log | Versi 1 hanya tercatat di database, tanpa halaman admin |
| Hosting | Database di Railway dan file di Supabase. Server Node harus berjalan terus (bukan serverless) untuk WebSocket dan HTTPS, serta dapat menjangkau layanan ClamAV. Penyedia server Node ditentukan saat rilis (service Railway yang berjalan terus adalah salah satu opsi) |
| Admin ikut absen | Ditentukan oleh jadwal kerja yang diisi; menu Chat Admin disembunyikan untuk admin di halaman user |
| Jam pulang di shift | Tetap sebagai informasi jadwal, tidak dipakai validasi |
| Shift default | Shift yang masih menjadi shift default karyawan aktif tidak bisa dinonaktifkan |
| Hari terjadwal di laporan | Hari yang punya record ikut dihitung terjadwal |
| Menu admin | Grup "Pengaturan" hanya label grup, bukan halaman |
| Hapus akun | Tidak ada hapus permanen, hanya nonaktifkan |

**Di luar lingkup versi 1**: absen pulang, registrasi dan lupa password mandiri, aplikasi native, penggajian, cuti berjenjang, super admin, deteksi fake GPS tingkat lanjut, notifikasi push saat aplikasi tertutup, dan hapus pesan chat.
