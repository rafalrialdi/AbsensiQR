# Project Instructions

## Graphify Instructions

- Gunakan Graphify untuk memahami struktur project.
- Periksa `graphify-out/GRAPH_REPORT.md` sebelum mengerjakan fitur.
- Gunakan `graph.json` untuk memahami hubungan antarfile dan dependency.
- Gunakan kemampuan query Graphify jika perlu menelusuri hubungan kode.
- Periksa kode sumber asli sebelum melakukan perubahan.
- Jangan hanya mengandalkan hasil graph.
- Jika graph belum tersedia, buat graph terlebih dahulu.
- Pastikan graph tetap diperbarui setelah perubahan kode.


## yang perlu di baca

- PRD-WebAbsensi-QR-FINAL.md
- absensi_qr_schema.sql 
- backend.md 
- frontend.md
- design.md
-  stitch_absensi_qr_web_app 

- frontend
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install react-router-dom @tanstack/react-query react-hook-form zod @hookform/resolvers react-error-boundary 
tanstaquery
suspensi
use memo
react memo
usecallback
"Pakai GSAP + ScrollTrigger, judul muncul per kata saat discroll"
pakai GSAP untuk setiap data yang berbentuk angka itu counternya naik dari 0 sampe ke data sekarang.

Tambahkan animasi GSAP untuk setiap baris data 
Yang saya mau:
1. Setiap baris data tidak langsung muncul. Baris masuk dengan efek geser dari samping + fade in, lalu berhenti di posisi barisnya.
2. Baris di kartu kiri masuk dari kiri (x: -60), baris di kartu kanan masuk dari kanan (x: 60), kalau kartu barisnya hanya satu di tengah buat barisnya masuk dari atas
3. Muncul satu per satu dengan stagger sekitar 0.1 detik, durasi 0.6 detik, ease "power3.out".
4. Saat pagination berganti halaman, jalankan animasi lagi untuk baris yang baru dirender.
5. Saat ada data realtime baru, animasikan hanya baris yang baru masuk, jangan semua baris. 
"Pasang Lenis untuk smooth scroll" 
pakai zod untuk ubah passwword dan syaratnya min 8 karakter, sesuai dengan prd
(gabungkan sesuai dengan kebutuhan prd libraya)
kalau libraya sudah ada, ga perlu instal ulang

- Backend
express
mysql2
dotenv
bcryptjs
jsonwebtoken
cors
helmet
multer
express-validator
morgan
@supabase/supabase-js
nodemon (devDependency)
(gabungkan sesuai dengan kebutuhan prd libraynya)
kalau libraya sudah ada, ga perlu instal ulang




## Coding Rules
- tiap halaman itu dikasih useeffect cek token kalau misal ga ada token akan          diarahkan ke halaman login
- di halaman login itu useffectnya kalau ada token akan dia langsung diarahkan ke halaman selanjutnya yang dimana halaman itu bisa diakses kalau ada token 
- Ikuti arsitektur project yang sudah ada.
- Jangan mengubah file yang tidak berkaitan dengan tugas.
- Hindari duplikasi kode.
- Pertahankan fitur yang sudah berjalan.


