# Design System — Absensi QR

Sistem desain untuk aplikasi absensi karyawan berbasis scan QR (sisi Karyawan dan sisi Admin).
Dokumen ini mengatur **token dan komponen**, bukan layout per halaman.

> Catatan sumber: gaya visual diadaptasi dari referensi eksternal (warna, tipografi, bentuk, bayangan, ritme spasi). Tidak ada logo, nama brand, ilustrasi, teks, atau aset lain yang disalin.

---

## 1. Kesan & Prinsip Desain

Antarmuka ini terasa seperti **poster olahraga kampus yang dirapikan menjadi alat kerja**: tebal, ceria, dan langsung terbaca, tanpa kehilangan ketelitian data. Dua bidang warna besar — krem hangat sebagai kanvas dan navy pekat sebagai tinta — membuat layar terasa seperti selembar kertas, bukan panel abu-abu korporat. Warna permen dipakai sebagai **kode status**, bukan hiasan: satu warna = satu arti, konsisten di badge, tabel, dan kartu statistik. Bentuk pil dan bayangan keras "stiker" memberi rasa fisik, sehingga tombol terasa bisa ditekan dan kartu terasa bisa diangkat. Hierarki dibangun dari **bobot huruf, ukuran, dan blok warna**, bukan dari garis tipis dan gradien. Semua keputusan harus lolos satu uji: *apakah karyawan yang sedang buru-buru di depan gerbang bisa menyelesaikan absen dalam tiga detik?*

**Prinsip operasional**

1. **Satu aksi utama per layar.** Tombol navy solid adalah aksi; sisanya putih, outline, atau ghost.
2. **Status selalu punya label teks**, tidak pernah hanya warna. Warna mempercepat, teks memastikan.
3. **Angka adalah warga kelas satu.** Semua angka memakai *tabular numerals* agar kolom jam, tanggal, dan rekap tidak bergoyang.
4. **Tidak ada elemen dekoratif yang memakan ruang data.** Ornamen hanya boleh di area kosong/hero, tidak di dalam tabel atau form.
5. **Mobile dulu untuk halaman Absensi**, desktop dulu untuk Admin. Komponen yang sama harus nyaman di 390px dan 1440px.

---

## 2. Token Warna

Semua teks yang bisa dibaca harus memakai token `ink`, `ink-soft`, `ink-muted`, atau token teks status. Token `mist` **hanya** untuk teks di atas permukaan gelap, ikon nonaktif, dan dekorasi.

### 2.1 Dasar & permukaan

| Token | Hex | Kegunaan |
|---|---|---|
| `--ink` | `#0E1A44` | Teks utama, tombol primary, sidebar, ikon aktif, garis tebal. Pengganti hitam. |
| `--ink-soft` | `#3D4A7A` | Teks sekunder, label kolom tabel, deskripsi, teks di dalam blok krem. |
| `--ink-muted` | `#5F6C92` | Teks tersier, placeholder, timestamp, helper text. Kontras ≥ 4.5:1 di krem & putih. |
| `--mist` | `#B9C4E8` | Teks sekunder **di atas navy**, ikon nonaktif, garis putus-putus, dekorasi. |
| `--paper` | `#FFF7EA` | Kanvas aplikasi (latar halaman). |
| `--surface` | `#FFFFFF` | Kartu, input, modal, panel. |
| `--surface-subtle` | `#F2F5FD` | Header tabel, area toolbar, latar baris genap (opsional). |
| `--surface-tint` | `#DCEBFF` | Isian lembut: hover baris, track progres, chip netral, ring fokus sekunder. |
| `--border` | `#DCE3F5` | Garis 1px antar baris, tepi kartu, tepi input (2px). |
| `--border-strong` | `#C3CEE8` | Garis pemisah yang perlu lebih tegas, outline tombol sekunder. |
| `--white` | `#FFFFFF` | Teks di atas navy/tombol gelap. |

### 2.2 Aksen utama (hanya satu)

| Token | Hex | Kegunaan |
|---|---|---|
| `--sky` | `#4A90F0` | Identitas aplikasi, tautan, item terpilih, grafik utama, ring fokus, indikator sesi aktif. |
| `--sky-hover` | `#3A7FDD` | Hover tautan/tombol beraksen biru. |
| `--sky-tint` | `#E4EFFF` | Latar lembut untuk info, baris terpilih, chip biru. |

> Tombol berwarna `--sky` **wajib** memakai teks `--ink` (kontras 4.9:1). Teks putih di atas `--sky` hanya boleh untuk ukuran ≥ 24px atau bobot 800 ≥ 19px.

### 2.3 Warna permen (khusus data, status, dan blok statistik)

| Token | Hex | Kegunaan terbatas |
|---|---|---|
| `--butter` | `#FFE45C` | Sorotan utama, kartu ajakan, item sidebar aktif, badge penting. Selalu dengan teks `--ink`. |
| `--tomato` | `#FF5A4E` | Aksen Alpha/error/destruktif. Teks di atasnya: `--ink` atau `--danger-text`. |
| `--saffron` | `#FFB020` | Aksen Terlambat/peringatan. |
| `--pink` | `#FF8AD0` | Kategori netral ke-1 (mis. Izin, label shift). |
| `--lilac` | `#B8A6FF` | Kategori netral ke-2 (mis. Sakit, label lokasi). |
| `--mint` | `#21B573` | Aksen Hadir/sukses (tambahan agar semantik absensi tetap jelas). |

**Aturan pemakaian:** maksimum **satu** warna permen non-status per area layar. Warna permen tidak boleh dipakai untuk tombol aksi umum, ikon navigasi, atau latar halaman penuh. Kombinasi teks resmi: teks `--ink` di atas semua warna permen.

### 2.4 Warna semantik

| Peran | Accent | Tint (latar) | Teks di tint | Pemakaian |
|---|---|---|---|---|
| Sukses | `#21B573` | `#DFF7EA` | `#0C6B41` | Absen berhasil, data tersimpan, sesi dibuka |
| Peringatan | `#FFB020` | `#FFF0D1` | `#8A5300` | Terlambat, sesi hampir tutup, kuota |
| Error | `#FF5A4E` | `#FFE1DE` | `#A32016` | Gagal scan, GPS di luar area, validasi |
| Info | `#4A90F0` | `#E4EFFF` | `#1C4E9E` | Petunjuk, pengumuman, tautan bantuan |

Semua pasangan teks-di-atas-tint di atas memiliki kontras ≥ 4.5:1.

### 2.5 Token status absensi

Badge status memakai latar tint + teks gelap + titik warna. **Tidak boleh** memakai teks putih di atas warna cerah.

| Status | Latar badge | Teks badge | Titik/ikon | Gaya tambahan |
|---|---|---|---|---|
| **Hadir** | `#DFF7EA` | `#0C6B41` | `#21B573` | — |
| **Terlambat** | `#FFF0D1` | `#8A5300` | `#FFB020` | — |
| **Izin** | `#E4EFFF` | `#1C4E9E` | `#4A90F0` | — |
| **Sakit** | `#F1EBFF` | `#5B3FA8` | `#B8A6FF` | — |
| **Alpha** | `#FFE1DE` | `#A32016` | `#FF5A4E` | Badge solid (`#FF5A4E` / teks `#0E1A44`) hanya di halaman rekap, untuk penekanan |
| **Libur** | `#E7EBF7` | `#3D4A7A` | `#B9C4E8` | Gaya outline: border 1px `#C3CEE8`, latar transparan |
| **Belum absen** | `#FFFFFF` | `#5F6C92` | `#B9C4E8` | Border 1.5px **putus-putus** `#B9C4E8`, ikon jam |

Aturan: setiap badge selalu berisi teks status dalam Bahasa Indonesia. Jangan pernah membedakan Hadir vs Terlambat hanya dari warna titik.

---

## 3. Tipografi

| Peran | Font | Fallback |
|---|---|---|
| Display / judul | **Bricolage Grotesque** (variable, 700–800) | Figtree, system-ui, sans-serif |
| Isi / UI / tabel | **Figtree** (variable, 400–800) | system-ui, sans-serif |
| Angka kode & koordinat | **JetBrains Mono** (400–700) | ui-monospace, monospace |

Font di-host sendiri (`woff2`, `font-display: swap`). `Inter`, `Times New Roman`, `Georgia`, dan serif default browser **dilarang**.

### 3.1 Skala

| Token | Ukuran (mobile → desktop) | Font | Bobot | Tracking | Line-height | Pemakaian |
|---|---|---|---|---|---|---|
| `display-xl` | `clamp(2.5rem, 6vw, 4rem)` (40→64px) | Bricolage | 800 | `-0.045em` | `0.9` | Angka/judul hero Absensi, jam besar |
| `h1` | `2rem → 2.5rem` (32→40px) | Bricolage | 800 | `-0.035em` | `1.0` | Judul halaman ("Rekap Absensi") |
| `h2` | `1.75rem → 2.25rem` (28→36px) | Bricolage | 800 | `-0.03em` | `1.0` | Judul seksi ("Absensi Hari Ini") |
| `h3` | `1.25rem` (20px) | Figtree | 800 | `-0.02em` | `1.2` | Judul kartu, judul modal |
| `body` | `1rem` (16px) | Figtree | 500 | `0` | `1.55` | Teks isi, isi chat, deskripsi |
| `body-sm` | `0.875rem` (14px) | Figtree | 500 | `0` | `1.5` | Teks bantu, sel tabel, keterangan |
| `label` | `0.875rem` (14px) | Figtree | 800 | `0` | `1.3` | Label form |
| `kicker` | `0.8125rem` (13px) | Figtree | 800 | `+0.06em`, UPPERCASE | `1.3` | Kicker di atas judul ("LIVE", "REKAP BULAN INI") |
| `caption` | `0.75rem` (12px) | Figtree | 600 | `0` | `1.4` | Timestamp, helper, metadata |
| `stat-number` | `2.5rem → 3.5rem` (40→56px) | Bricolage | 800, tabular | `-0.04em` | `0.95` | Angka kartu statistik |
| `table-header` | `0.75rem` (12px) | Figtree | 800 | `+0.06em`, UPPERCASE | `1.2` | Header tabel |
| `table-number` | `0.875rem` (14px) | Figtree | 700, tabular | `0` | `1.4` | Jam, tanggal, jumlah di tabel |
| `button` | `1.0625rem` (17px) | Figtree | 800 | `0` | `1` | Label tombol besar |
| `badge` | `0.75rem` (12px) | Figtree | 800 | `+0.02em` | `1` | Badge status |

### 3.2 Aturan

- `font-variant-numeric: tabular-nums` **wajib** untuk: jam masuk/pulang, tanggal, jumlah hari, persentase, koordinat, dan semua kolom angka tabel.
- Lebar baca teks paragraf maksimum **68ch**.
- Body minimum **14px**; tidak boleh lebih kecil, kecuali badge/caption 12px.
- Judul tidak boleh memakai gradien teks, bayangan teks, atau outline.
- Input di mobile **16px** agar iOS tidak melakukan zoom otomatis.
- Huruf kapital hanya untuk kicker, header tabel, dan label status; jangan menulis kalimat panjang dalam kapital.

---

## 4. Spasi, Radius, Bayangan, Lebar

### 4.1 Spasi (basis 4px)

| Token | Nilai | Pemakaian umum |
|---|---|---|
| `space-1` | 4px | Jarak ikon–teks kecil, gap badge |
| `space-2` | 8px | Label–input, gap antar chip |
| `space-3` | 12px | Gap antar elemen form, padding sel |
| `space-4` | 16px | Padding kartu mobile, gap tombol |
| `space-5` | 20px | Padding kartu desktop (kecil) |
| `space-6` | 24px | Padding kartu standar, gap grid |
| `space-7` | 28px | Padding modal / panel |
| `space-8` | 32px | Jarak antar blok dalam kartu besar |
| `space-10` | 40px | Jarak antar kartu di dashboard |
| `space-12` | 48px | Jarak seksi |
| `space-16` | 64px | Jarak seksi besar |
| `space-20` | 80px | Ruang napas hero / area kosong |

Jarak antar seksi: `clamp(2.5rem, 6vw, 4rem)`. Jarak antar kartu grid: 16px mobile, 24px desktop.

### 4.2 Radius

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `radius-sm` | 12px | Item menu, tooltip, baris terpilih |
| `radius-md` | 16px | Input, dropdown, select, textarea, bubble chat |
| `radius-lg` | 24px | Kartu, container tabel, kartu statistik, upload |
| `radius-xl` | 28px | Modal, sheet, panel, puncak "lembar" krem |
| `radius-full` | 999px | Tombol, badge, chip, avatar, tab, pagination |

Jangan memakai radius 8px atau kurang, kecuali elemen mikro (dot, track progres).

### 4.3 Bayangan

| Token | Nilai | Pemakaian |
|---|---|---|
| `shadow-card` | `0 8px 0 rgba(14,26,68,0.10)` | Kartu, panel tabel |
| `shadow-card-hover` | `0 10px 0 rgba(14,26,68,0.12)` + `translateY(-1px)` | Kartu yang bisa diklik |
| `shadow-button` | `0 4px 0 rgba(14,26,68,0.22)` | Tombol primary/danger |
| `shadow-button-light` | `0 4px 0 rgba(14,26,68,0.08)` | Tombol sekunder putih |
| `shadow-pressed` | `0 2px 0 rgba(14,26,68,0.22)` + `translateY(2px)` | Saat tombol ditekan |
| `shadow-float` | `0 24px 48px -24px rgba(14,26,68,0.35)` | Modal, dropdown, toast, date picker |
| `shadow-topbar` | `0 6px 16px -10px rgba(14,26,68,0.25)` | Topbar saat halaman di-scroll |

Larangan: bayangan glow berwarna, `box-shadow` berlapis lebih dari 2, dan bayangan blur besar pada elemen kecil.

### 4.4 Lebar & grid

| Konteks | Nilai |
|---|---|
| Shell aplikasi | maksimum **1440px**, latar `--paper` |
| Konten utama | maksimum **1200px**, padding horizontal 16 / 24 / 32px |
| Sidebar admin | **264px** (collapse **84px**) |
| Form & halaman baca | maksimum **680px** |
| Panel chat | maksimum **760px**, tinggi mengikuti viewport |
| Grid dashboard | 12 kolom, gap 24px; kartu statistik 4 kolom |
| Tinggi minimum layar penuh | `100dvh` — **jangan** `100vh` |

---

## 5. Spesifikasi Komponen

### 5.1 Tombol

| Varian | Latar | Teks | Border | Bayangan | Dipakai untuk |
|---|---|---|---|---|---|
| **Primary** | `--ink` | `--white` | — | `shadow-button` | Aksi utama: "Absen Sekarang", "Simpan", "Ekspor" |
| **Secondary** | `--surface` | `--ink` | 1.5px `--border-strong` | `shadow-button-light` | Aksi pendamping: "Batal", "Filter", "Unduh contoh" |
| **Ghost** | transparan | `--ink` | — | — | Toolbar, aksi dalam kartu, "Lihat semua" |
| **Danger** | `--tomato` | `--ink` | — | `0 4px 0 rgba(163,32,22,0.35)` | Konfirmasi hapus, nonaktifkan user |
| **Accent** | `--butter` | `--ink` | — | `shadow-button-light` | Satu ajakan khusus per layar (mis. "Buka Sesi Absen") |
| **Ikon** | `--surface` / transparan | `--ink` | 1.5px `--border` (jika di krem) | — | Aksi cepat, tutup, navigasi tabel |

**Ukuran**

| Ukuran | Tinggi | Padding-x | Font | Ikon |
|---|---|---|---|---|
| `sm` | 36px | 16px | 14px / 800 | 16px |
| `md` (default) | 44px | 20px | 15px / 800 | 18px |
| `lg` | 52px | 28px | 17px / 800 | 20px |
| `xl` (CTA Absensi) | 56px | 32px | 17px / 800 | 20px |
| Ikon saja | 44×44 (mobile), 40×40 (desktop) | — | — | 20px |

Semua tombol `radius-full`, `display: inline-flex`, `gap: 8px`, `user-select: none`.

**State**

| State | Perubahan |
|---|---|
| Hover | `translateY(-1px)`, bayangan naik satu tingkat, latar menggelap 6% (`--sky-hover` untuk accent) |
| Active / ditekan | `translateY(2px)`, `shadow-pressed`, durasi 75ms |
| Focus-visible | ring 3px `--sky` + offset 2px putih (di atas navy: ring `--butter`) |
| Disabled | latar `--border`, teks `#8B96B8`, tanpa bayangan, `cursor: not-allowed`, `aria-disabled="true"` |
| Loading | lebar dikunci, label diganti "Memproses…" + tiga titik berdenyut, tombol nonaktif, **tanpa spinner berputar** |

Di mobile (< 768px), tombol aksi utama pada form menjadi **full-width**; dua tombol berdampingan ditumpuk dengan primary di bawah.

### 5.2 Input teks & textarea

- Tinggi **52px** (mobile & desktop), `radius-md` 16px, border **2px** `--border`, latar `--surface`, padding-x 16px.
- Font **16px / 500** `--ink`. Placeholder `--ink-muted` 80%, bobot 500.
- Label di atas (14px/800, `--ink`), jarak 8px. Helper di bawah (12px/500, `--ink-muted`), jarak 6px. Error menggantikan helper.
- Ikon kiri 18px `--ink-soft` dengan padding-x 44px; ikon kanan untuk aksi (mata sandi, hapus) sebagai tombol 32px.

| State | Tampilan |
|---|---|
| Default | border `--border`, latar putih |
| Hover | border `--border-strong` |
| Focus | border 2px `--ink` + halo 4px `rgba(74,144,240,0.20)`; `outline: none` |
| Terisi | teks `--ink`; tombol hapus muncul di kanan |
| Error | border `--tomato`, halo `rgba(255,90,78,0.15)`, pesan 12px/700 `--danger-text` + ikon peringatan 14px |
| Sukses | border `--mint`, ikon centang 16px `--mint` di kanan |
| Disabled | latar `--surface-subtle`, teks `#8B96B8`, border `#E7EBF7` |
| Read-only | latar `--paper`, border putus-putus `--border`, teks `--ink-soft` |

Textarea: `min-height: 112px`, padding 14px 16px, `resize: vertical`, penghitung karakter 12px di kanan bawah.

### 5.3 Dropdown / Select

- Trigger setinggi **48px** (form) atau **36px** (filter toolbar), `radius-md`, tampilan sama dengan input.
- Chevron 18px di kanan, berputar 180° saat terbuka (200ms).
- Menu: latar `--surface`, `radius-md`, border 1px `--border`, `shadow-float`, padding 6px, lebar minimal selebar trigger, `max-height: 288px` dengan scroll.
- Item: tinggi **44px**, `radius-sm`, padding-x 12px, font 14px/600; ikon 18px opsional.
  - Hover/fokus: latar `--surface-tint`.
  - Terpilih: latar `--sky-tint`, teks `--ink`, centang `--sky` di kanan.
  - Nonaktif: teks `#8B96B8`, tanpa hover.
- Label grup: 11px/800 UPPERCASE `--ink-muted`, padding 8px 12px.
- Multi-select: chip 28px di dalam trigger, `radius-full`, latar `--surface-tint`, teks 13px/700, tombol hapus 16px.
- Kosong: "Tidak ada hasil" 14px `--ink-muted` di tengah, padding 24px.
- Keyboard: ↑/↓, Home/End, Enter/Space memilih, Esc menutup, ketik untuk mencari. Gunakan `aria-expanded`, `role="listbox"`, `aria-activedescendant`.

### 5.4 Date picker

- Trigger 48px dengan ikon kalender 18px di kiri, format tampilan `22 Nov 2026` (Bahasa Indonesia).
- Panel **320px**, `radius-xl` 28px (desktop) / 20px, padding 16px, `shadow-float`.
- Header: nama bulan + tahun 16px/800, tombol prev/next 36px `radius-full`, hover `--surface-tint`.
- Grid 7 kolom, nama hari 11px/800 UPPERCASE `--ink-muted`, sel tanggal **40×40** `radius-full`, 14px/700.
  - Hover: `--surface-tint`.
  - Hari ini: border 2px `--ink`, latar transparan.
  - Terpilih: latar `--ink`, teks `--white`, 800.
  - Rentang: latar `--sky-tint`, teks `--ink`; ujung rentang solid `--ink`.
  - Di luar bulan: teks `--mist`.
  - Nonaktif (hari libur / tanggal terkunci): teks `--mist`, garis coret halus, `cursor: not-allowed`.
- Baris preset (pill 32px): "Hari ini", "7 hari terakhir", "Bulan ini".
- Mobile (< 768px): muncul sebagai **bottom sheet** `radius-xl` atas, tinggi maksimum 90dvh, padding bawah + safe-area, tombol "Terapkan" full-width.

### 5.5 Upload foto dengan preview

**Dropzone**
- `radius-lg` 24px, border **2px putus-putus** `--mist`, latar `--surface`, padding 32px, teks tengah.
- Lingkaran ikon 56px latar `--ink`, ikon kamera 24px `--butter`.
- Judul 16px/800: "Ambil atau unggah foto". Hint 13px/500 `--ink-muted`: "JPG atau PNG, maksimal 5 MB".
- Hover: border `--sky`, latar `#F7FBFF`.
- Drag-over: border solid `--sky`, latar `--sky-tint`, skala 1.01.
- Error: border `--tomato`, pesan di bawah dropzone + tombol "Coba lagi".

**Preview**
- Rasio **1:1** untuk foto absensi, **4:3** untuk lampiran izin; `object-fit: cover`, `radius-lg`.
- Tombol aksi berada **di bawah** preview (bukan menimpa foto): "Ganti foto" (secondary) + "Hapus" (ghost/danger teks), tinggi 40px.
- Saat mengunggah: preview diberi lapisan `--ink` 45% + teks putih "Mengunggah… 45%" dan progress bar 4px `--butter`; tombol dinonaktifkan. Tanpa spinner.
- Selesai: badge centang 24px `--mint` di sudut kanan atas preview (di luar area wajah) + teks "Foto tersimpan" 12px.
- Foto wajib punya `alt` deskriptif, mis. "Pratinjau foto absen Rani, 22 Nov 2026".

### 5.6 Kartu

- Latar `--surface`, `radius-lg` 24px, padding 20px (mobile) / 24–28px (desktop), border 1px `rgba(220,227,245,0.9)`, `shadow-card`.
- Pola header: kicker (13px/800) → judul `h3` → aksi kanan (ghost 14px/800 dengan chevron).
- Kartu interaktif: hover `translateY(-1px)` + `shadow-card-hover`; active `scale(0.99)`.
- Varian:
  - `card--flat`: tanpa bayangan, border 1px saja (untuk area padat data).
  - `card--tint`: latar `--surface-tint` / `--butter` / `--pink` / `--lilac`, teks `--ink`, tanpa bayangan atau `shadow-card`.
  - `card--dark`: latar `--ink`, teks `--white`, aksen `--butter`; dipakai maksimal satu per layar.
- Jangan menumpuk kartu di dalam kartu lebih dari satu tingkat. Untuk kepadatan tinggi, ganti kartu dengan pemisah `border-top`.

### 5.7 Kartu statistik

- Grid: 4 kolom (≥1024px) → 2 kolom (768–1023px) → 2 kolom ringkas (<768px). Satu kartu utama boleh membentang 2 kolom di mobile.
- Tinggi minimum 120px, padding 20px, `radius-lg`, latar `--surface` atau tint status.
- Susunan: kicker (12px/800 UPPERCASE `--ink-muted`) → angka `stat-number` → satuan 14px/700 `--ink-soft` → delta pill 12px/800.
- Ikon opsional 40px `radius-full` di kanan atas, latar tint status, ikon 20px.
- Bar aksen kiri 4px (opsional) memakai warna status untuk kartu rekap per status.
- Delta pill: naik `#DFF7EA`/`#0C6B41` dengan panah atas; turun `#FFE1DE`/`#A32016` dengan panah bawah. Jangan menampilkan delta jika data pembanding tidak ada.
- Angka wajib tabular; jangan memalsukan angka atau persentase.

### 5.8 Badge status

- Tinggi **26px**, padding-x 10px, `radius-full`, font 12px/800, `gap: 6px`.
- Titik 6px `radius-full` (opsional bila sudah ada ikon).
- Ikon status 14px bila perlu (mis. jam untuk Terlambat, silang untuk Alpha).
- Varian: `soft` (default, latar tint), `outline` (Libur/Belum absen), `solid` (hanya Alpha di rekap).
- Badge tidak boleh menjadi satu-satunya pembawa informasi — selalu ada teks.
- Di tabel, badge tidak boleh lebih lebar dari 120px; teks panjang dipotong dengan tooltip.

### 5.9 Tabel

**Container**
- Latar `--surface`, `radius-lg` 24px, border 1px `--border`, `overflow: hidden`, `shadow-card` opsional.
- Toolbar di atas tabel (bukan di dalam container): search 320px, filter pill, tombol ekspor; `gap: 12px`, `flex-wrap: wrap`.

**Header**
- Latar `--surface-subtle`, tinggi 48px, teks 12px/800 UPPERCASE `--ink-soft`, tracking `+0.06em`, padding-x 16px.
- Sticky saat scroll vertikal (`top: 0`, `z-index: 1`), border-bottom 1px `--border`.
- Kolom bisa diurutkan: ikon panah 14px, `aria-sort` wajib.

**Baris**
- Tinggi **56px** desktop, 64px bila berisi avatar dua baris; padding-x 16px.
- Teks 14px/600 `--ink`; kolom sekunder 14px/500 `--ink-soft`.
- Border-bottom 1px `#EDF1FB`; baris terakhir tanpa border.
- Hover: latar `#F7FAFF`.
- Terpilih: latar `--sky-tint` + garis kiri 3px `--ink`.
- Sel angka: rata kanan, tabular.
- Sel nama: avatar 32px + nama 14px/700 + NIK 12px `--ink-muted`.
- Kolom aksi: tombol ikon 36px ghost, muncul saat hover di desktop, selalu tampil di perangkat sentuh.

**Pagination (footer)**
- Tinggi 64px, border-top 1px `--border`, padding-x 16px.
- Kiri: "Menampilkan 1–10 dari 128" 13px `--ink-muted`.
- Kanan: tombol prev/next 36px `radius-full`, nomor halaman 36px (aktif: latar `--ink`, teks putih), pemilih "10 / halaman".
- Mobile: ganti menjadi "Muat lebih banyak" (secondary, full-width) + teks jumlah.

**Empty / loading / error** — lihat bagian 6. Empty state berada di dalam `tbody` dengan `colspan` penuh, tinggi minimum 280px.

**Mobile (< 768px)**: tabel rekap berubah menjadi **daftar kartu**. Setiap baris menjadi kartu `radius-md` berisi: nama + badge status di baris atas, lalu grid 2 kolom label/nilai (tanggal, jam masuk, jam pulang, shift), dan aksi di bawah. Alternatif: tabel dengan scroll horizontal + kolom pertama sticky; pilih salah satu per halaman, jangan campur.

### 5.10 Sidebar (Admin)

- Lebar **264px**, collapse **84px**, latar `--ink`, teks `--mist`, tinggi penuh, `position: sticky`, padding 16px, `border-radius: 0`.
- Area logo: tinggi 64px, nama aplikasi Bricolage 20px/800 `--white`, tombol collapse 32px di kanan.
- Label grup: 11px/800 UPPERCASE, `#8C99C4`, tracking `+0.08em`, padding 16px 12px 8px.
- Item menu: tinggi **44px**, `radius-sm` 12px, padding-x 12px, `gap: 12px`, ikon 20px, label 15px/700.
  - Default: transparan, teks `--mist`.
  - Hover: latar `rgba(255,255,255,0.08)`, teks `--white`.
  - Aktif: latar `--butter`, teks `--ink`, ikon `--ink`, bobot 800. Tanpa bayangan.
  - Focus-visible: ring 3px `--butter` offset 2px.
- Badge menu (jumlah chat/izin menunggu): tinggi 20px, padding-x 6px, `radius-full`, latar `--tomato`, teks `--ink`, 11px/800. Pada item aktif: latar `--ink`, teks `--butter`.
- Collapse: hanya ikon 20px di tengah, tooltip muncul di kanan (panel `--ink`, teks putih, 12px/700, `radius-sm`), badge berubah menjadi titik 8px.
- Footer sidebar: kartu profil mini (avatar 32px + nama 13px/700 + peran 11px) di atas tombol "Keluar".
- **< 1024px**: sidebar menjadi **drawer** lebar 288px, masuk dari kiri 240ms, overlay `rgba(14,26,68,0.45)` + blur 2px, tombol tutup 44px, body scroll dikunci, fokus terjebak di drawer.

### 5.11 Topbar & dropdown profil

- Tinggi **72px** desktop / **64px** mobile, sticky, latar `rgba(255,247,234,0.92)` + `backdrop-filter: blur(8px)`, border-bottom 1px `--border`; saat scroll tambah `shadow-topbar`.
- Kiri: tombol menu 44px (mobile), judul halaman 18px/800, breadcrumb 13px `--ink-muted` (desktop).
- Kanan: search 320px (desktop, 40px, `radius-full`, latar `--surface`), tombol notifikasi 44px dengan titik `--tomato` 8px, pemisah vertikal 24px, tombol profil.
- Tombol profil: avatar 40px + nama 14px/800 + peran 12px `--ink-muted` + chevron 16px; di mobile hanya avatar.
- **Dropdown profil**: lebar 280px, `radius-xl` 20px, latar `--surface`, `shadow-float`, padding 8px, muncul 180ms (`opacity` + `scale(0.98→1)`, origin kanan atas).
  - Header: avatar 40px + nama 15px/800 + email 13px `--ink-muted`, padding 12px, border-bottom 1px `--border`.
  - Item: tinggi 44px, `radius-sm`, ikon 18px, teks 14px/700; hover `--surface-tint`.
  - Pemisah 1px, lalu "Keluar" dengan teks & ikon `--danger-text`.
  - Tutup dengan Esc, klik luar, atau pilih item.

### 5.12 Modal konfirmasi

- Overlay `rgba(14,26,68,0.50)`, blur 2px, fade 150ms.
- Panel maksimum **480px**, `radius-xl` 28px, latar `--surface`, padding 28px, `shadow-float`, di tengah layar.
- Ikon lingkaran 48px di kiri atas judul: tint `--danger` untuk destruktif, `--sky` untuk informatif.
- Judul `h3` 22px/800 Bricolage, tracking `-0.02em`; isi 15px/500 `--ink-soft`, maksimum 3 baris, sebutkan konsekuensi secara eksplisit.
- Footer: `gap: 12px`, rata kanan di desktop. Urutan: **Batal** (secondary) lalu **Aksi** (primary/danger). Di mobile: ditumpuk, aksi utama full-width di bawah.
- Animasi: panel `scale(0.96→1)` + `translateY(8px→0)`, 200ms `--ease-spring`.
- Aksesibilitas: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, Esc = batal, fokus awal pada "Batal".
- Contoh teks: judul "Hapus data karyawan?" · isi "Riwayat absensi Rani akan dihapus permanen dan tidak bisa dikembalikan." · tombol "Batal" / "Ya, hapus".

### 5.13 Toast & alert

**Toast**
- Desktop: `position: fixed`, kanan bawah 24px, lebar **360px**, `radius-md` 16px, latar `--surface`, border kiri **4px** warna semantik, `shadow-float`, padding 14px 16px.
- Isi: ikon 20px dalam lingkaran tint 32px, judul 14px/800, deskripsi 13px/500 `--ink-muted`, tombol tutup 28px.
- Mobile (< 768px): lebar `calc(100% - 32px)`, di bawah topbar (atas layar), slide turun.
- Auto-dismiss 4 detik (error 8 detik), pause saat hover/fokus, maksimum 3 toast bertumpuk, `gap: 12px`.
- Animasi: `translateY(-8px)` + fade 180ms masuk, 150ms keluar.

**Alert inline**
- Sama warna dengan toast, tanpa bayangan, `radius-md`, padding 12px 14px, lebar penuh, ikon di kiri.
- Dipakai untuk error validasi form, peringatan GPS di luar radius, dan info sesi.

### 5.14 Bubble chat

- Baris pesan: `gap: 8px`, margin bawah 12px; avatar 32px hanya untuk lawan bicara, sejajar bawah bubble.
- Bubble: `max-width: 72%` desktop / `82%` mobile, padding 12px 14px, font 15px/500, line-height 1.5.
  - **Lawan bicara (admin/karyawan lain)**: latar `--surface`, border 1px `--border`, teks `--ink`, `radius-lg` dengan sudut kiri-bawah 6px.
  - **Diri sendiri**: latar `--ink`, teks `--white`, `radius-lg` dengan sudut kanan-bawah 6px.
- Metadata di bawah bubble: 11px/600 `--ink-muted`, jam + status ("Terkirim", "Dibaca" + centang ganda).
- Pemisah hari: pill di tengah, latar `--paper`, teks 11px/800 UPPERCASE `--ink-muted`.
- Lampiran gambar: `radius-md`, maksimum 240px, rasio asli, bisa diketuk untuk diperbesar.
- Bubble pesan gagal: border kiri 3px `--tomato` + teks "Gagal terkirim · Kirim ulang" 12px/700.
- Composer: latar `--surface`, border-top 1px `--border`, padding 12px; input `radius-full` 24px yang tumbuh sampai 5 baris; tombol lampiran 40px; tombol kirim **44px lingkaran** latar `--ink`, ikon `--butter`; nonaktif saat kosong (latar `--border`, ikon `#8B96B8`).
- Indikator "sedang mengetik": tiga titik 6px berdenyut di bubble abu `--surface-tint`.

### 5.15 Avatar

- Ukuran: **24, 32, 40, 48, 64, 96px**, `radius-full`, `object-fit: cover`.
- Foto: ring 2px `--white` saat bertumpuk atau di atas navy.
- Inisial: latar dipilih deterministik dari set tint (`--surface-tint`, `#FFF7D1`, `#FFE4F4`, `#F1EBFF`, `#FFF0D1`, `#DFF7EA`), teks `--ink`, bobot 800, ukuran huruf 40% dari diameter.
- Status kehadiran online: titik 10px di kanan bawah, ring 2px putih; online `--mint`, offline `--mist`.
- Grup avatar: overlap `-8px`, maksimum 4 + chip "+3" 32px.
- Wajib `alt` berisi nama; jika dekoratif gunakan `alt=""` dan `aria-hidden`.

### 5.16 Indikator sesi absen

**Pill**
- Tinggi **32px**, padding-x 12px, `radius-full`, `gap: 8px`, teks 13px/800.
- **Dibuka**: latar `#DFF7EA`, teks `#0C6B41`, titik 8px `--mint` berdenyut (2s, berhenti saat `prefers-reduced-motion`).
- **Ditutup**: latar `#E7EBF7`, teks `#3D4A7A`, titik 8px `#8B96B8` statis, ikon gembok 14px.
- **Segera berakhir** (< 30 menit): latar `#FFF0D1`, teks `#8A5300`, titik `--saffron`.
- Jam sesi di sebelah pill: 13px/800 tabular, mis. "07.00 – 09.00".

**Banner (halaman Absensi)**
- Kartu `radius-lg`, latar tint sesuai status, padding 20px, `gap: 16px`.
- Ikon lingkaran 44px latar `--ink`, ikon `--butter`.
- Judul 16px/800 + subjudul 13px/500 (`--ink-soft`) berisi rentang waktu dan lokasi.
- Aksi kanan: pill `--ink`/putih 40px ("Scan QR") atau nonaktif saat ditutup.
- Saat ditutup: tampilkan alasan dan jam buka berikutnya, bukan sekadar tombol mati.

---

## 6. State Tampilan Umum

### 6.1 Loading — skeleton

- Bentuk skeleton **meniru layout aslinya** (lebar, tinggi, radius) — bukan kotak generik.
- Gradien: `linear-gradient(90deg, #DCEBFF 0%, #FFFFFF 50%, #DCEBFF 100%)`, `background-size: 200% 100%`, animasi 1.4s linear infinite.
- Teks: tinggi 12px `radius-full`; judul: 24px `radius-sm`; avatar: lingkaran; kartu: `radius-lg` setinggi kartu asli.
- Tampilkan skeleton hanya jika proses > 300ms untuk menghindari kedip.
- **Dilarang** spinner berputar, progress lingkaran, atau teks "Loading…" tanpa bentuk.
- Untuk aksi (simpan/scan): gunakan label "Memproses…" + tiga titik berdenyut, lebar tombol tetap.

### 6.2 Kosong

- Komposisi terpusat, padding 48px 24px.
- Lingkaran 96px latar `--surface-tint` berisi ikon garis navy 32px (bukan ilustrasi stok).
- Judul 18px/800, satu kalimat penjelas 14px/500 `--ink-muted` (maksimum 2 baris), lalu satu aksi sekunder.
- Contoh: "Belum ada absensi hari ini" · "Data akan muncul setelah karyawan melakukan scan QR." · tombol "Buka sesi absen".
- Untuk tabel: empty state di dalam `tbody`, tinggi minimum 280px, tanpa header kolom yang menggantung tanpa data (sembunyikan header atau tampilkan header + baris kosong).
- Untuk chat: "Belum ada pesan" · "Mulai percakapan dengan admin." · tombol "Tulis pesan".

### 6.3 Error

- **Inline (form/aksi)**: border `--tomato`, pesan 12px/700 `--danger-text` + ikon 14px, di bawah field.
- **Blok**: alert `--danger` dengan judul 14px/800 + penjelasan + tombol "Coba lagi" (secondary).
- **Halaman**: kartu `radius-lg` dengan ikon 48px tint `--danger`, judul 20px/800, penjelasan 14px, tombol "Muat ulang" (primary) dan "Hubungi admin" (ghost).
- Pesan harus menyebut penyebab dan langkah berikutnya, mis. "Lokasi Anda di luar radius kantor (1,8 km dari titik absen). Mendekatlah ke area kantor lalu coba lagi."
- Jangan menampilkan kode error mentah ke karyawan; simpan di detail yang bisa dibuka admin.

### 6.4 Sukses

- Aksi singkat: toast `--success` 4 detik + perubahan state tombol.
- Aksi penting (absen berhasil): kartu sukses `radius-lg` dengan lingkaran centang 56px `#DFF7EA`/`#0C6B41`, judul "Absen berhasil", ringkasan 3 baris (jam, lokasi, shift), dan satu aksi "Lihat riwayat".
- Form tersimpan: alert inline `--success` di atas form + fokus kembali ke judul seksi.
- Animasi: centang digambar 300ms, kartu `scale(0.98→1)`. Tidak ada konfeti.

---

## 7. Aturan Responsif

Breakpoint:

| Nama | Lebar | Sasaran utama |
|---|---|---|
| `mobile` | < 768px | HP karyawan (390–430px) |
| `tablet` | 768–1023px | Tablet absensi, laptop kecil |
| `desktop` | ≥ 1024px | Admin & karyawan desktop |
| `wide` | ≥ 1440px | Konten berhenti melebar di 1200px |

### 7.1 Perilaku komponen

| Komponen | Desktop ≥1024 | Tablet 768–1023 | Mobile <768 |
|---|---|---|---|
| Sidebar admin | Tetap, 264px (collapse 84px) | Drawer + tombol menu | Drawer penuh 288px, overlay |
| Tabel rekap | Tabel penuh | Sembunyikan kolom sekunder (shift, perangkat), scroll horizontal, kolom nama sticky | Berubah menjadi daftar kartu; pagination → "Muat lebih banyak" |
| Kartu statistik | 4 kolom | 2 kolom | 2 kolom ringkas; kartu utama membentang 2 kolom |
| Grid form | 2 kolom | 2 kolom | 1 kolom, label di atas |
| Toolbar tabel | Satu baris | Dua baris (search penuh) | Ditumpuk: search full-width, filter jadi baris pill scroll horizontal |
| Modal | Panel tengah 480px | Panel tengah | Bottom sheet, `radius-xl` atas, aksi full-width |
| Date picker | Popover | Popover | Bottom sheet |
| Toast | Kanan bawah | Kanan bawah | Atas, full-width minus 32px |
| Dropdown profil | Panel 280px | Panel 280px | Full-width sheet dari atas, item 48px |
| Bubble chat | 72% | 78% | 82%, avatar 28px |
| Navigasi karyawan | Topbar horizontal | Topbar + tab | **Bottom tab bar** 4 item (Absen, Riwayat, Chat, Pengaturan), tinggi 64px + safe-area |
| Tombol aksi utama | Sebaris dengan aksi lain | Sebaris | Full-width, primary paling bawah |

### 7.2 Aturan wajib

- **Tidak boleh ada scroll horizontal** pada level halaman di lebar 375px. Jika ada, itu bug.
- Semua multi-kolom runtuh menjadi satu kolom di < 768px, kecuali grid statistik (2 kolom) dan pasangan label/nilai di kartu.
- Tipografi memakai `clamp()`; body tidak pernah < 14px.
- Target sentuh minimum **44×44px** dengan jarak minimal 8px antar target.
- Padding halaman: 16px (mobile), 24px (tablet), 32px (desktop).
- Gambar dan pratinjau foto selalu `max-width: 100%`; tidak boleh memaksa lebar melebihi viewport.
- Bottom tab bar memakai `padding-bottom: env(safe-area-inset-bottom)`; konten diberi `padding-bottom` setara tinggi tab.
- Gunakan `min-height: 100dvh`, bukan `100vh`.
- Uji di 375px, 390px, 768px, 1024px, 1440px.

---

## 8. Ikon, Animasi, Aksesibilitas

### 8.1 Ikon

- Library: **Lucide** (`lucide-react` / `lucide`). Gaya garis, `stroke-width: 2` (1.75 untuk ukuran 16px), ujung membulat — konsisten dengan tipografi tebal dan bentuk pil.
- Ukuran: 16px (inline teks/badge), 18px (input, tombol md), 20px (tombol lg, item sidebar), 24px (empty state, modal), 32px (ilustrasi state kosong).
- Warna ikon mengikuti warna teks; ikon dekoratif `aria-hidden="true"`.
- Tombol ikon wajib punya `aria-label` berbahasa Indonesia.
- Ikon status yang sering muncul: `check-circle` (Hadir), `clock` (Terlambat), `file-text` (Izin), `thermometer` (Sakit), `x-circle` (Alpha), `calendar-off` (Libur), `circle-dashed` (Belum absen), `qr-code`, `map-pin`, `camera`, `lock`.
- Jangan mencampur ikon garis dan ikon solid dalam satu layar (kecuali titik status).

### 8.2 Animasi & transisi

| Token | Nilai | Pemakaian |
|---|---|---|
| `ease-spring` | `cubic-bezier(0.3, 1.6, 0.5, 1)` | Munculnya modal, dropdown, kartu, hover angkat |
| `ease-standard` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Perubahan warna, fade, slide |
| `duration-fast` | 120ms | Hover warna, focus ring |
| `duration-base` | 200ms | Tombol, dropdown, tooltip |
| `duration-slow` | 280ms | Drawer, bottom sheet |
| `stagger` | 40ms per item (maks. 8 item) | Daftar kartu/baris saat mount |

- Hover: `translateY(-1px)`; tekan: `scale(0.98)` atau `translateY(2px)` dengan `shadow-pressed`, 75ms.
- Denyut titik sesi: `opacity 1 → 0.45 → 1`, 2s `ease-in-out`, hanya pada titik 8px.
- Shimmer skeleton 1.4s linear.
- Hanya animasikan `transform` dan `opacity`. Jangan animasikan `width`, `height`, `top`, `left`, atau `box-shadow` pada elemen yang sering berubah.
- Hormati `prefers-reduced-motion: reduce`: matikan transform, denyut, dan stagger; sisakan fade singkat.
- Tidak ada animasi tak berujung pada teks atau tabel.

### 8.3 Aksesibilitas

**Kontras (sudah diverifikasi)**

| Pasangan | Rasio | Status |
|---|---|---|
| `#0E1A44` di `#FFF7EA` | ≈ 15.8:1 | Lolos AAA |
| `#0E1A44` di `#FFFFFF` | ≈ 16.8:1 | Lolos AAA |
| `#3D4A7A` di `#FFF7EA` | ≈ 8.0:1 | Lolos AAA |
| `#5F6C92` di `#FFFFFF` | ≈ 5.2:1 | Lolos AA |
| `#FFFFFF` di `#0E1A44` | ≈ 16.8:1 | Lolos AAA |
| `#0E1A44` di `#4A90F0` | ≈ 5.2:1 | Lolos AA |
| `#0E1A44` di `#FFE45C` | ≈ 13.2:1 | Lolos AAA |
| `#0E1A44` di `#FF5A4E` | ≈ 5.5:1 | Lolos AA |
| `#0C6B41` di `#DFF7EA` | ≈ 5.9:1 | Lolos AA |
| `#A32016` di `#FFE1DE` | ≈ 6.2:1 | Lolos AA |

**Aturan**

- Teks putih **tidak boleh** di atas `--sky`, `--butter`, `--saffron`, `--pink`, `--lilac`, atau `--tomato` untuk ukuran < 24px. Gunakan `--ink`.
- Fokus selalu terlihat: ring 3px `--sky` + offset 2px putih pada permukaan terang; ring 3px `--butter` pada permukaan navy. Jangan pernah `outline: none` tanpa pengganti.
- Target sentuh minimal 44×44px; ikon 16px tetap dibungkus area 44px.
- Status tidak boleh hanya warna: selalu ada teks + ikon.
- Form: `<label for>` eksplisit, `aria-describedby` untuk helper/error, `aria-invalid="true"` saat error, error diumumkan lewat `aria-live="polite"`.
- Toast: `role="status"` (sukses/info) atau `role="alert"` (error), `aria-live` sesuai.
- Modal & drawer: focus trap, Esc menutup, fokus kembali ke pemicu setelah ditutup, `aria-modal="true"`.
- Tabel: `<caption>` (boleh `sr-only`), `th scope="col"`, `aria-sort` pada kolom terurut.
- Jangan mematikan zoom; input 16px di mobile.
- Gambar bermakna punya `alt` deskriptif; gambar dekoratif `alt=""`.
- Bahasa antarmuka **Bahasa Indonesia**; istilah teknis (QR, GPS) boleh dipertahankan.

---

## 9. Larangan (Anti-Pattern)

1. Tidak ada emoji di UI, teks, atau `alt`.
2. Tidak memakai font `Inter`, `Times New Roman`, `Georgia`, `Garamond`, atau serif default browser.
3. Tidak ada hitam murni `#000000` — gunakan `--ink`.
4. Tidak ada glow neon, bayangan berwarna menyala, atau gradien ungu/biru.
5. Tidak ada gradien teks pada judul.
6. Tidak ada spinner berputar; loading selalu skeleton atau shimmer.
7. Tidak ada teks yang menimpa foto/ilustrasi. Setiap elemen punya ruang sendiri.
8. Tidak ada layout "3 kartu fitur sama besar". Gunakan grid asimetris, 2 kolom zig-zag, atau 4/2 kolom dengan satu kartu utama.
9. Tidak ada data palsu: jangan mengarang angka kehadiran, persentase, atau jam. Jika belum ada data, tampilkan empty state atau `[data]`.
10. Tidak ada label gaya "REKAP // 2026" — pemisah miring seperti itu bukan tipografi, hanya kebiasaan.
11. Tidak ada teks pemuas seperti "Scroll untuk menjelajah", panah memantul, atau "Selamat datang di aplikasi kami".
12. Tidak ada nama contoh generik ("John Doe", "Acme") — gunakan nama Indonesia yang wajar dan konsisten.
13. Tidak ada kursor kustom, `z-index` bertumpuk tanpa alasan, atau `h-screen`.
14. Tidak ada teks putih di atas warna permen (gagal kontras).
15. Tidak ada ikon tanpa label pada aksi penting.
16. Tidak ada glassmorphism selain topbar.
17. Tidak ada bahasa Inggris di antarmuka ("Submit", "Cancel", "Settings").
18. Tidak ada lebih dari satu warna permen non-status per area layar.
19. Tidak ada border-radius < 12px pada elemen yang bisa diklik.
20. Tidak ada tombol nonaktif tanpa penjelasan penyebab (mis. sesi ditutup → sebutkan jam buka).

---

## 10. Lampiran — Token CSS

```css
:root {
  /* Tinta & permukaan */
  --ink: #0E1A44;
  --ink-soft: #3D4A7A;
  --ink-muted: #5F6C92;
  --mist: #B9C4E8;
  --paper: #FFF7EA;
  --surface: #FFFFFF;
  --surface-subtle: #F2F5FD;
  --surface-tint: #DCEBFF;
  --border: #DCE3F5;
  --border-strong: #C3CEE8;

  /* Aksen utama */
  --sky: #4A90F0;
  --sky-hover: #3A7FDD;
  --sky-tint: #E4EFFF;

  /* Permen (terbatas) */
  --butter: #FFE45C;
  --tomato: #FF5A4E;
  --saffron: #FFB020;
  --pink: #FF8AD0;
  --lilac: #B8A6FF;
  --mint: #21B573;

  /* Semantik */
  --success: #21B573;
  --success-tint: #DFF7EA;
  --success-text: #0C6B41;
  --warning: #FFB020;
  --warning-tint: #FFF0D1;
  --warning-text: #8A5300;
  --danger: #FF5A4E;
  --danger-tint: #FFE1DE;
  --danger-text: #A32016;
  --info: #4A90F0;
  --info-tint: #E4EFFF;
  --info-text: #1C4E9E;

  /* Status absensi */
  --status-hadir-bg: #DFF7EA;
  --status-hadir-text: #0C6B41;
  --status-terlambat-bg: #FFF0D1;
  --status-terlambat-text: #8A5300;
  --status-izin-bg: #E4EFFF;
  --status-izin-text: #1C4E9E;
  --status-sakit-bg: #F1EBFF;
  --status-sakit-text: #5B3FA8;
  --status-alpha-bg: #FFE1DE;
  --status-alpha-text: #A32016;
  --status-libur-bg: #E7EBF7;
  --status-libur-text: #3D4A7A;
  --status-belum-bg: #FFFFFF;
  --status-belum-text: #5F6C92;

  /* Tipografi */
  --font-display: "Bricolage Grotesque", "Figtree", system-ui, sans-serif;
  --font-sans: "Figtree", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;

  /* Radius */
  --radius-sm: 12px;
  --radius-md: 16px;
  --radius-lg: 24px;
  --radius-xl: 28px;
  --radius-full: 999px;

  /* Bayangan */
  --shadow-card: 0 8px 0 rgba(14, 26, 68, 0.10);
  --shadow-card-hover: 0 10px 0 rgba(14, 26, 68, 0.12);
  --shadow-button: 0 4px 0 rgba(14, 26, 68, 0.22);
  --shadow-button-light: 0 4px 0 rgba(14, 26, 68, 0.08);
  --shadow-pressed: 0 2px 0 rgba(14, 26, 68, 0.22);
  --shadow-float: 0 24px 48px -24px rgba(14, 26, 68, 0.35);
  --shadow-topbar: 0 6px 16px -10px rgba(14, 26, 68, 0.25);

  /* Gerak */
  --ease-spring: cubic-bezier(0.3, 1.6, 0.5, 1);
  --ease-standard: cubic-bezier(0.2, 0.8, 0.2, 1);
  --duration-fast: 120ms;
  --duration-base: 200ms;
  --duration-slow: 280ms;

  /* Tata letak */
  --shell-max: 1440px;
  --content-max: 1200px;
  --sidebar-w: 264px;
  --sidebar-w-collapsed: 84px;
  --topbar-h: 72px;
}
```

### Checklist implementasi

- [ ] Font Bricolage Grotesque + Figtree di-host sendiri, `font-display: swap`.
- [ ] Semua angka uang/jam/tanggal memakai `font-variant-numeric: tabular-nums`.
- [ ] Semua badge status memakai token `--status-*` dan menyertakan teks.
- [ ] Fokus keyboard terlihat di setiap elemen interaktif.
- [ ] Tidak ada target sentuh < 44px.
- [ ] Tabel rekap punya tampilan kartu di < 768px.
- [ ] Skeleton meniru bentuk konten, bukan spinner.
- [ ] Diuji di 375, 390, 768, 1024, 1440px.
