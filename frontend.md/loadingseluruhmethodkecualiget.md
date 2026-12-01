# Loading State untuk Semua Method Kecuali GET

Aturan ini berlaku untuk setiap aksi yang mengubah data: **POST, PUT, PATCH, DELETE**.
Request **GET tidak ikut** aturan ini (tidak perlu menonaktifkan tombol).

---

## Tujuan

1. Mencegah request terkirim dua kali (double submit) saat pengguna menekan tombol berulang.
2. Memberi tahu pengguna bahwa proses sedang berjalan.

---

## Aturan Wajib

1. Saat request **dimulai**, tombol pemicu langsung:
   - dinonaktifkan (`disabled`),
   - diberi tampilan **sedikit pudar** (opacity sekitar `0.6`),
   - kursor berubah menjadi `not-allowed`,
   - teks diganti indikator loading diberi spinner kecil.
2. Saat request **selesai** (berhasil **atau** gagal), tombol dikembalikan ke keadaan normal. Gunakan `finally`, jangan hanya di blok `then`, supaya tombol tidak macet kalau terjadi error.
3. Selama loading, handler harus **menolak klik ganda** juga di sisi kode (guard), bukan hanya mengandalkan atribut `disabled`.
4. Berlaku untuk **semua** tombol yang memicu POST, PUT, PATCH, dan DELETE: simpan, kirim, hapus, update, login, daftar, upload, dan sebagainya.
5. Untuk form dengan beberapa tombol, nonaktifkan semua tombol aksi di form itu selama request berjalan.
6. Jangan terapkan loading ini pada request GET (ambil data, pencarian, pagination).

---

## CSS Standar

```css
button:disabled,
button[aria-busy="true"] {
  opacity: 0.6;            /* warna dipudarkan sedikit */
  cursor: not-allowed;
  pointer-events: none;    /* cegah klik tambahan */
}
```

Kalau memakai Tailwind:

```html
<button class="disabled:opacity-60 disabled:cursor-not-allowed">Simpan</button>
```

---

## Contoh: React (Hook Reusable)

```jsx
import { useState } from "react";

// Hook untuk membungkus aksi non-GET
export function useSubmit(action) {
  const [loading, setLoading] = useState(false);

  const run = async (...args) => {
    if (loading) return;               // guard klik ganda
    setLoading(true);
    try {
      return await action(...args);
    } finally {
      setLoading(false);               // selalu dikembalikan
    }
  };

  return { run, loading };
}

// Pemakaian
function FormSimpan() {
  const { run: simpan, loading } = useSubmit(async (data) => {
    const res = await fetch("/api/item", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Gagal menyimpan");
  });

  return (
    <button
      onClick={() => simpan({ nama: "contoh" })}
      disabled={loading}
      aria-busy={loading}
      className="disabled:opacity-60 disabled:cursor-not-allowed"
    >
      {loading ? "Menyimpan..." : "Simpan"}
    </button>
  );
}
```

---

## Checklist Pengujian

- [ ] Klik tombol cepat berkali-kali hanya mengirim **satu** request.
- [ ] Tombol terlihat sedikit pudar dan tidak bisa diklik saat loading.
- [ ] Tombol kembali normal setelah request berhasil.
- [ ] Tombol kembali normal setelah request **gagal** (matikan internet untuk mengetes).
- [ ] Request GET tidak menonaktifkan tombol apa pun.
- [ ] Semua tombol POST/PUT/PATCH/DELETE di aplikasi sudah mengikuti aturan ini.

---

## Catatan Tambahan

- Pencegahan di sisi klien ini bukan jaminan penuh. Untuk aksi penting seperti pembayaran atau pembuatan pesanan, tambahkan juga perlindungan di server, misalnya **idempotency key** atau pengecekan duplikat.
- Jangan hanya menonaktifkan tombol tanpa `finally`. Kalau request error, tombol akan macet selamanya.
