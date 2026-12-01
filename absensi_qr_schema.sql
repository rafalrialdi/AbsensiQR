-- =====================================================================
-- Skema database: Web Absensi Berbasis Scan QR
-- Mengikuti PRD v1.7 + catatan perubahan yang sudah diputuskan
-- Target: MySQL 8.0+ / MariaDB 10.5+ (InnoDB, utf8mb4)
--
-- Catatan penting:
-- 1. Waktu (DATETIME) disimpan dalam UTC. Atur zona waktu server database ke UTC.
--    Kolom "tanggal" (DATE) adalah tanggal lokal (Asia/Jakarta) yang dihitung aplikasi.
-- 2. Status yang TIDAK disimpan (dihitung saat ditampilkan oleh fungsi statusHarian):
--    Alpha, Libur, Belum absen.
-- 3. Tidak ada hapus permanen untuk users dan shifts (cukup dinonaktifkan), jadi semua
--    foreign key memakai RESTRICT agar riwayat tidak rusak.
-- 4. Sesi login memakai JWT + users.token_version, jadi tidak ada tabel sesi.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS absensi_qr
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE absensi_qr;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- 1. settings: pengaturan sistem (halaman Pengaturan > Umum)
-- ---------------------------------------------------------------------
CREATE TABLE settings (
  kunci        VARCHAR(64)  NOT NULL,
  nilai        VARCHAR(255) NOT NULL DEFAULT '',
  diubah_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (kunci)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. shifts: jam kerja (Pengaturan > Shift). Tidak dihapus, hanya dinonaktifkan.
--    jam_pulang hanya informasi jadwal, tidak dipakai untuk validasi.
-- ---------------------------------------------------------------------
CREATE TABLE shifts (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nama             VARCHAR(60)  NOT NULL,
  jam_masuk        TIME         NOT NULL,
  jam_pulang       TIME         NOT NULL,
  toleransi_menit  SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  aktif            TINYINT(1)   NOT NULL DEFAULT 1,
  dibuat_pada      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_shifts_nama (nama)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. locations: lokasi kerja + kode QR statis (Pengaturan > Lokasi & QR)
--    kode_qr harus string acak (dibuat server), hanya tampil di halaman admin.
-- ---------------------------------------------------------------------
CREATE TABLE locations (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nama          VARCHAR(100) NOT NULL,
  latitude      DECIMAL(9,6) NOT NULL,
  longitude     DECIMAL(9,6) NOT NULL,
  radius_meter  SMALLINT UNSIGNED NOT NULL DEFAULT 50,
  kode_qr       VARCHAR(64)  NOT NULL,
  aktif         TINYINT(1)   NOT NULL DEFAULT 1,
  dibuat_pada   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_locations_kode_qr (kode_qr)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. users: karyawan dan admin
--    hari_kerja: array JSON angka ISO (1=Senin ... 7=Minggu), mis. [1,2,3,4,5,6]
--    Kolom jadwal (tanggal_mulai, hari_kerja, shift_default_id) boleh NULL
--    karena admin yang tidak ikut absen tidak memerlukannya.
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nama                  VARCHAR(120) NOT NULL,
  nip_email             VARCHAR(160) NOT NULL,
  password_hash         VARCHAR(255) NOT NULL,
  role                  ENUM('user','admin') NOT NULL DEFAULT 'user',
  foto_profil           VARCHAR(255) NULL,
  aktif                 TINYINT(1)   NOT NULL DEFAULT 1,
  wajib_ganti_password  TINYINT(1)   NOT NULL DEFAULT 1,
  token_version         INT UNSIGNED NOT NULL DEFAULT 0,

  -- jadwal kerja
  tanggal_mulai         DATE NULL,
  tanggal_berhenti      DATE NULL,
  hari_kerja            JSON NULL,
  shift_default_id      INT UNSIGNED NULL,

  -- data profil (opsional, teks bebas, diisi admin)
  nik                   VARCHAR(40)  NULL,   -- nomor induk karyawan, bukan nomor KTP
  jabatan               VARCHAR(100) NULL,
  departemen            VARCHAR(100) NULL,
  penempatan            VARCHAR(100) NULL,
  atasan_langsung       VARCHAR(100) NULL,

  dibuat_pada           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diubah_pada           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_users_nip_email (nip_email),
  UNIQUE KEY uq_users_nik (nik),
  KEY idx_users_role_aktif (role, aktif),
  CONSTRAINT fk_users_shift_default
    FOREIGN KEY (shift_default_id) REFERENCES shifts (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. attendance_sessions: sesi absen yang dibuka/ditutup admin
--    Sesi dianggap terbuka jika aktif = 1 DAN sekarang <= dibuka_pada + durasi_sesi_menit
--    (dicek di aplikasi, tanpa cron).
--    Kolom aktif_unik + UNIQUE menjamin hanya SATU sesi aktif per lokasi.
--    Saat tombol Buka ditekan, aplikasi harus menutup dulu record lama yang sudah hangus
--    (aktif = 0) dalam satu transaksi.
-- ---------------------------------------------------------------------
CREATE TABLE attendance_sessions (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  lokasi_id     INT UNSIGNED NOT NULL,
  dibuka_oleh   INT UNSIGNED NOT NULL,
  dibuka_pada   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ditutup_pada  DATETIME     NULL,
  aktif         TINYINT(1)   NOT NULL DEFAULT 1,
  aktif_unik    TINYINT GENERATED ALWAYS AS (IF(aktif = 1, 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_satu_sesi_aktif (lokasi_id, aktif_unik),
  KEY idx_sessions_lokasi_dibuka (lokasi_id, dibuka_pada),
  CONSTRAINT fk_sessions_lokasi
    FOREIGN KEY (lokasi_id) REFERENCES locations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sessions_admin
    FOREIGN KEY (dibuka_oleh) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. attendances: satu record absen per karyawan per hari
--    Hanya status yang tersimpan: Hadir, Terlambat, Izin, Sakit.
--    Record sumber 'manual' tidak punya foto, GPS, dan waktu_scan (NULL).
--    jarak_meter dan lampiran_nama: tambahan agar kolom "Jarak" di Rekap dan nama
--    lampiran bisa ditampilkan tanpa dihitung ulang.
-- ---------------------------------------------------------------------
CREATE TABLE attendances (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id        INT UNSIGNED NOT NULL,
  tanggal        DATE         NOT NULL,
  shift_id       INT UNSIGNED NOT NULL,
  lokasi_id      INT UNSIGNED NULL,
  waktu_scan     DATETIME     NULL,
  status         ENUM('Hadir','Terlambat','Izin','Sakit') NOT NULL,
  foto_lokasi    VARCHAR(255) NULL,
  latitude       DECIMAL(9,6) NULL,
  longitude      DECIMAL(9,6) NULL,
  accuracy       DECIMAL(8,2) NULL,
  jarak_meter    DECIMAL(8,2) NULL,
  sumber         ENUM('scan','manual') NOT NULL DEFAULT 'scan',
  dibuat_oleh    INT UNSIGNED NULL,          -- id admin untuk record manual
  catatan        TEXT NULL,
  lampiran       VARCHAR(255) NULL,
  lampiran_nama  VARCHAR(255) NULL,
  dibuat_pada    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diubah_pada    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_attendance_user_tanggal (user_id, tanggal),
  KEY idx_attendance_tanggal (tanggal),
  KEY idx_attendance_status (status),
  CONSTRAINT fk_att_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_att_shift
    FOREIGN KEY (shift_id) REFERENCES shifts (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_att_lokasi
    FOREIGN KEY (lokasi_id) REFERENCES locations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_att_admin
    FOREIGN KEY (dibuat_oleh) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. holidays: hari libur global untuk semua karyawan (Pengaturan > Hari Libur)
-- ---------------------------------------------------------------------
CREATE TABLE holidays (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  tanggal      DATE         NOT NULL,
  nama         VARCHAR(120) NOT NULL,
  catatan      VARCHAR(255) NULL,
  dibuat_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_holidays_tanggal (tanggal)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8. schedule_exceptions: pengecualian jadwal per orang
--    tipe 'libur' = hari yang biasanya masuk tetapi libur
--    tipe 'masuk' = hari yang biasanya libur tetapi masuk (shift_id opsional)
--    Izin/sakit BUKAN pengecualian libur (dicatat lewat attendances).
--    Urutan pengecekan jadwal: pengecualian > holidays > users.hari_kerja.
-- ---------------------------------------------------------------------
CREATE TABLE schedule_exceptions (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,
  tanggal      DATE         NOT NULL,
  tipe         ENUM('libur','masuk') NOT NULL,
  shift_id     INT UNSIGNED NULL,
  catatan      VARCHAR(255) NULL,
  dibuat_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exception_user_tanggal (user_id, tanggal),
  KEY idx_exception_tanggal (tanggal),
  CONSTRAINT fk_exc_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_exc_shift
    FOREIGN KEY (shift_id) REFERENCES shifts (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 9. conversations: satu karyawan = satu percakapan dengan admin
--    Dibuat saat pesan pertama dikirim (atau saat user pertama membuka Chat).
-- ---------------------------------------------------------------------
CREATE TABLE conversations (
  id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id              INT UNSIGNED NOT NULL,
  terakhir_pesan_pada  DATETIME NULL,
  dibuat_pada          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_conversation_user (user_id),
  KEY idx_conversation_terakhir (terakhir_pesan_pada),
  CONSTRAINT fk_conv_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 10. messages: pesan chat (teks di database, file di storage privat)
--     lampiran = nama file acak di storage; lampiran_nama = nama asli.
--     client_id dibuat klien agar pengiriman ulang tidak membuat pesan ganda.
--     pengirim_id disimpan untuk admin dan TIDAK dikirim ke user
--     (user melihat nama dan foto tetap dari settings).
-- ---------------------------------------------------------------------
CREATE TABLE messages (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id  INT UNSIGNED NOT NULL,
  pengirim_id      INT UNSIGNED NOT NULL,
  pengirim_role    ENUM('user','admin') NOT NULL,
  isi              TEXT NULL,
  lampiran         VARCHAR(255) NULL,
  lampiran_nama    VARCHAR(255) NULL,
  lampiran_tipe    VARCHAR(100) NULL,
  lampiran_ukuran  INT UNSIGNED NULL,           -- dalam byte, maksimal 10 MB
  client_id        CHAR(36) NULL,
  dibaca_pada      DATETIME NULL,
  dibuat_pada      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_message_client (conversation_id, client_id),
  KEY idx_message_conv_id (conversation_id, id),
  KEY idx_message_belum_dibaca (conversation_id, pengirim_role, dibaca_pada),
  CONSTRAINT fk_msg_conv
    FOREIGN KEY (conversation_id) REFERENCES conversations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_msg_pengirim
    FOREIGN KEY (pengirim_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 11. audit_logs: jejak aksi sensitif admin
--     (reset password, ubah role/status, absen manual, regenerate QR, ubah pengaturan)
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id      INT UNSIGNED NOT NULL,
  aksi          VARCHAR(80)  NOT NULL,
  target_tabel  VARCHAR(60)  NULL,
  target_id     VARCHAR(40)  NULL,
  nilai_lama    JSON NULL,
  nilai_baru    JSON NULL,
  dibuat_pada   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_admin (admin_id),
  KEY idx_audit_target (target_tabel, target_id),
  KEY idx_audit_waktu (dibuat_pada),
  CONSTRAINT fk_audit_admin
    FOREIGN KEY (admin_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- DATA AWAL (SEED)
-- =====================================================================

-- Pengaturan bawaan (rentang validasi dicek di server, bukan di database)
INSERT INTO settings (kunci, nilai) VALUES
  ('durasi_sesi_menit', '180'),
  ('gps_accuracy_max_m', '100'),
  ('zona_waktu', 'Asia/Jakarta'),
  ('foto_maks_mb', '5'),
  ('nama_admin_chat', 'Admin AbsensiQR'),
  ('foto_admin_chat', '');

-- Shift awal
INSERT INTO shifts (nama, jam_masuk, jam_pulang, toleransi_menit, aktif) VALUES
  ('Pagi',  '08:00:00', '17:00:00', 10, 1),
  ('Siang', '13:00:00', '21:00:00', 10, 1),
  ('Malam', '22:00:00', '06:00:00', 10, 1);

-- Satu lokasi awal. Ganti koordinat dengan titik lokasi kerja yang sebenarnya.
-- kode_qr di bawah hanya penampung acak; di aplikasi, buat ulang dengan generator
-- yang aman (crypto.randomBytes) lewat tombol "Buat Ulang Kode".
INSERT INTO locations (nama, latitude, longitude, radius_meter, kode_qr) VALUES
  ('Kantor Pusat', -6.225571, 106.808742, 50,
   SUBSTRING(SHA2(CONCAT(UUID(), RAND()), 256), 1, 24));

-- Admin pertama: buat lewat skrip seed di aplikasi (password harus di-hash bcrypt/argon2),
-- bukan lewat SQL. Contoh bentuk datanya:
--
-- INSERT INTO users (nama, nip_email, password_hash, role, wajib_ganti_password)
-- VALUES ('Budi Santoso', 'budi.santoso@perusahaan.co.id', '<HASH_BCRYPT_DARI_APLIKASI>', 'admin', 1);
