# Loading State: Skeleton Loader (Ghost Elements)

Panduan standar loading state untuk **data yang di-fetch** (GET) pada halaman kaya konten seperti media sosial, e-commerce, dan dashboard.

## 1. Prinsip Utama

Dibandingkan spinner konvensional, skeleton loader memberi ilusi bahwa data dimuat lebih cepat, karena pengguna langsung melihat **struktur layout** halaman yang akan muncul.

- Skeleton meniru bentuk, ukuran, dan posisi konten asli (avatar, judul, paragraf, gambar, kartu).
- Gunakan **animasi shimmer**: kilauan tipis yang bergerak horizontal, agar tampilan terasa dinamis.
- Layout tidak boleh bergeser (no layout shift) saat data asli muncul.

## 2. Kapan Dipakai

| Situasi | Gunakan |
|---|---|
| Halaman/list/dashboard yang mengambil data (GET) | Skeleton loader |
| Feed, daftar produk, tabel, kartu statistik | Skeleton loader |
| Aksi singkat (submit form, klik tombol) | Spinner kecil di dalam tombol |
| Proses panjang dengan progres terukur | Progress bar |

## 3. Spesifikasi Visual

| Properti | Nilai |
|---|---|
| Warna dasar (light) | `#e5e7eb` |
| Warna highlight shimmer (light) | `#f3f4f6` |
| Warna dasar (dark) | `#2a2a2e` |
| Warna highlight shimmer (dark) | `#3a3a40` |
| Border radius | Sama dengan elemen asli (teks `4px`, kartu `8-12px`, avatar `50%`) |
| Arah animasi | Horizontal, kiri ke kanan |
| Durasi | `1.5s` |
| Timing function | `ease-in-out` |
| Iterasi | `infinite` |
| Lebar highlight | Sekitar 40% dari lebar elemen |

## 4. CSS Shimmer

```css
:root {
  --skeleton-base: #e5e7eb;
  --skeleton-highlight: #f3f4f6;
}

@media (prefers-color-scheme: dark) {
  :root {
    --skeleton-base: #2a2a2e;
    --skeleton-highlight: #3a3a40;
  }
}

.skeleton {
  display: block;
  background-color: var(--skeleton-base);
  background-image: linear-gradient(
    90deg,
    var(--skeleton-base) 0%,
    var(--skeleton-highlight) 50%,
    var(--skeleton-base) 100%
  );
  background-size: 200% 100%;
  background-repeat: no-repeat;
  border-radius: 4px;
  animation: shimmer 1.5s ease-in-out infinite;
}

@keyframes shimmer {
  0%   { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* Aksesibilitas: hormati preferensi pengurangan gerak */
@media (prefers-reduced-motion: reduce) {
  .skeleton { animation: none; }
}

/* Varian bentuk */
.skeleton-text   { height: 1em; margin-bottom: 8px; }
.skeleton-title  { height: 1.5em; width: 60%; margin-bottom: 12px; }
.skeleton-avatar { width: 48px; height: 48px; border-radius: 50%; }
.skeleton-image  { width: 100%; aspect-ratio: 16 / 9; border-radius: 8px; }
```

## 5. Contoh Komponen (React)

```jsx
// Skeleton.jsx
export function Skeleton({ className = "", style }) {
  return <span className={`skeleton ${className}`} style={style} aria-hidden="true" />;
}

// PostCardSkeleton.jsx
export function PostCardSkeleton() {
  return (
    <div className="card" role="status" aria-label="Memuat konten">
      <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
        <Skeleton className="skeleton-avatar" />
        <div style={{ flex: 1 }}>
          <Skeleton className="skeleton-title" />
          <Skeleton className="skeleton-text" style={{ width: "40%" }} />
        </div>
      </div>
      <Skeleton className="skeleton-image" />
      <Skeleton className="skeleton-text" style={{ marginTop: 16 }} />
      <Skeleton className="skeleton-text" style={{ width: "80%" }} />
    </div>
  );
}
```

## 6. Penggunaan dengan Data Fetching

```jsx
import { useEffect, useState } from "react";

function PostList() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/posts", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Gagal memuat data");
        return res.json();
      })
      .then(setPosts)
      .catch((err) => {
        if (err.name !== "AbortError") setError(err);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  if (error) return <p>Terjadi kesalahan. Silakan coba lagi.</p>;

  if (loading) {
    // Jumlah skeleton = perkiraan jumlah item yang tampil
    return Array.from({ length: 5 }).map((_, i) => <PostCardSkeleton key={i} />);
  }

  return posts.map((p) => <PostCard key={p.id} post={p} />);
}
```

## 7. Aturan Penggunaan

**Lakukan:**
- Samakan dimensi skeleton dengan konten asli agar tidak terjadi layout shift.
- Tampilkan jumlah skeleton sesuai perkiraan jumlah item (mis. 5-8 kartu).
- Sinkronkan animasi shimmer antar elemen dalam satu halaman.
- Tampilkan state error yang jelas jika fetch gagal, jangan biarkan skeleton berjalan selamanya.
- Tambahkan jeda kecil (sekitar 200ms) sebelum menampilkan skeleton agar tidak berkedip pada respons yang sangat cepat.

**Hindari:**
- Menggunakan skeleton dan spinner bersamaan pada area yang sama.
- Animasi terlalu cepat (< 1s) atau terlalu kontras karena mengganggu mata.
- Skeleton yang bentuknya jauh berbeda dari konten asli.
- Menampilkan skeleton untuk konten statis yang tidak butuh fetch (header, navigasi).

## 8. Aksesibilitas

- Pada kontainer skeleton gunakan `role="status"` dan `aria-label="Memuat konten"`.
- Tandai elemen skeleton individual dengan `aria-hidden="true"`.
- Setelah data siap, gunakan `aria-busy="false"` pada kontainer (atau `aria-busy="true"` selama loading).
- Nonaktifkan animasi saat `prefers-reduced-motion: reduce`.

## 9. Checklist Implementasi

- [ ] Skeleton meniru layout asli (avatar, judul, teks, gambar)
- [ ] Shimmer horizontal, durasi 1.5s, infinite
- [ ] Mendukung light dan dark mode
- [ ] Tidak ada layout shift saat data muncul
- [ ] State error dan empty state tersedia
- [ ] Fetch dibatalkan (AbortController) saat komponen unmount
- [ ] Aksesibilitas dan reduced motion terpenuhi

## Referensi

- [Skeleton Loader: An Overview, Purpose, Usage and Design](https://blog.prototypr.io/skeleton-loader-an-overview-purpose-usage-and-design-173b5340d0e1)
