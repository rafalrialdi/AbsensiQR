# Panduan ErrorBoundary

Dokumen ini menjelaskan cara memakai komponen `ErrorBoundary` di project, mulai dari UI bawaan, fallback kustom, sampai pola penempatan yang direkomendasikan.

---

## 1. Apa itu ErrorBoundary?

Komponen React yang menangkap error JavaScript pada komponen anak (saat render) lalu menampilkan UI cadangan (**fallback**) sebagai pengganti. Tanpa ErrorBoundary, error di satu komponen kecil bisa membuat seluruh aplikasi blank.

**Yang ditangkap:**
- Error saat render
- Error di lifecycle method
- Error di constructor komponen anak

**Yang TIDAK ditangkap:**
- Error di event handler (`onClick`, dll) → pakai `try/catch`
- Error async (`fetch`, `setTimeout`, promise) → lihat bagian 8
- Error saat server-side rendering
- Error di ErrorBoundary itu sendiri

---

## 2. Kode Komponen

File: `src/components/ErrorBoundary.jsx`

```jsx
import React from 'react';
import { FiAlertCircle, FiRefreshCw } from 'react-icons/fi';

const isDev = import.meta.env.DEV;

const hasArrayChanged = (a = [], b = []) =>
  a.length !== b.length || a.some((item, i) => !Object.is(item, b[i]));

export class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary menangkap error:', error, errorInfo.componentStack);
    this.props.onError?.(error, errorInfo); // hook untuk Sentry dsb.
  }

  componentDidUpdate(prevProps) {
    // Reset otomatis kalau resetKeys berubah (misal: pindah halaman)
    if (
      this.state.hasError &&
      hasArrayChanged(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.handleReset();
    }
  }

  handleReset = () => {
    this.props.onReset?.();
    this.setState({ hasError: false, error: null });
  };

  render() {
    const { hasError, error } = this.state;
    const { fallback, children } = this.props;

    if (!hasError) return children;

    if (typeof fallback === 'function') {
      return fallback(error, this.handleReset);
    }
    if (fallback) return fallback;

    return (
      <div className="paket-state paket-state--error" role="alert">
        <p className="paket-state-title">
          <FiAlertCircle aria-hidden="true" />
          Terjadi Kesalahan
        </p>
        <p className="paket-state-text">
          {isDev && error?.message
            ? error.message
            : 'Terjadi masalah saat memuat halaman. Silakan coba lagi.'}
        </p>
        <button
          className="paket-button paket-button--primary paket-state-button"
          type="button"
          onClick={this.handleReset}
        >
          <FiRefreshCw aria-hidden="true" />
          Coba Lagi
        </button>
      </div>
    );
  }
}
```

### CSS pendukung

Karena ErrorBoundary bisa muncul di halaman mana pun, style fallback bawaan diletakkan **global** di `src/index.css` (bukan di `paket.css` yang hanya dimuat halaman Paket). Blok ini self-contained, di-scope ke `.paket-state--error`.

```css
/* ErrorBoundary default fallback (global, self-contained) */
.paket-state--error {
  max-width: 32rem;
  margin: 2rem auto;
  padding: 1.5rem;
  border: 1px solid #e5e7eb;
  border-radius: 0.875rem;
  background-color: #ffffff;
  text-align: center;
}

.paket-state--error .paket-state-title {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: #141b2b;
  font-size: 1rem;
  font-weight: 600;
}

.paket-state--error .paket-state-text {
  margin-top: 0.375rem;
  color: #4b5563;
  font-size: 0.875rem;
  line-height: 1.55;
}

.paket-state--error .paket-state-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  width: auto;
  margin: 1rem auto 0;
  padding: 0.625rem 1.25rem;
  border: 0;
  border-radius: 0.5rem;
  background-color: #4f46e5;
  color: #ffffff;
  font-family: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 18px -10px rgba(79, 70, 229, 0.7);
}

.paket-state--error .paket-state-button:hover {
  background-color: #4338ca;
}
```

---

## 3. Props

| Prop | Tipe | Wajib | Fungsi |
|------|------|-------|--------|
| `children` | node | ya | Konten yang dilindungi |
| `fallback` | elemen / function | tidak | UI pengganti. Kalau kosong, UI bawaan dipakai |
| `onReset` | function | tidak | Dipanggil saat reset (klik "Coba Lagi" atau `resetKeys` berubah). Cocok untuk refetch |
| `onError` | function(error, info) | tidak | Dipanggil saat error tertangkap. Cocok untuk Sentry/logging |
| `resetKeys` | array | tidak | Kalau isinya berubah, boundary reset otomatis |

---

## 4. Alur Kerja `render()`

```
tidak ada error                  → tampilkan children (konten normal)
ada error + fallback function    → panggil fallback(error, reset)
ada error + fallback elemen      → tampilkan fallback itu
ada error + tanpa fallback       → tampilkan UI bawaan (ikon + pesan + tombol)
```

Catatan: ada atau tidaknya `fallback`, mekanisme di belakangnya (tangkap error, logging, `onError`, `resetKeys`, `handleReset`) **tetap berjalan**. Yang diganti hanya tampilannya.

---

## 5. Rekomendasi Praktis

| Lokasi | Pilihan | Alasan |
|--------|---------|--------|
| Root aplikasi / halaman penuh | **UI bawaan** | Ada pesan jelas + tombol "Coba Lagi" |
| Komponen kecil (widget, kartu, sidebar) | **Fallback kustom ringkas** | UI bawaan terlalu besar dan mencolok |
| Bagian penting yang butuh retry | **Fallback function + tombol** | Bisa memanggil `reset` |
| Fallback elemen tanpa tombol | **Hindari** untuk bagian penting | User tidak bisa mencoba lagi tanpa refresh |

---

## 6. Skenario Pemakaian

### A. Root aplikasi (UI bawaan, di dalam Router)

Karena `resetKeys` membutuhkan `useLocation`, root boundary harus berada **di dalam** `<Router>`. Buat komponen kecil `RootErrorBoundary`, lalu bungkus `AuthProvider` + `Routes`. Ini implementasi yang dipakai di `src/App.jsx`:

```jsx
import { useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';

function RootErrorBoundary({ children }) {
  const { pathname } = useLocation();

  return <ErrorBoundary resetKeys={[pathname]}>{children}</ErrorBoundary>;
}

export default function App() {
  return (
    <Router>
      <ScrollToTop />
      <RootErrorBoundary>
        <AuthProvider>
          <Routes>{/* ... */}</Routes>
        </AuthProvider>
      </RootErrorBoundary>
    </Router>
  );
}
```

Catatan: bila root boundary ditaruh di `main.jsx` (di luar `<Router>`), `useLocation` tidak bisa dipakai sehingga `resetKeys={[location.pathname]}` tidak berfungsi.

### B. Halaman penuh (UI bawaan + reset otomatis + refetch)

`resetKeys` membuat error hilang otomatis saat user pindah halaman. `onReset` memicu refetch saat tombol diklik.

```jsx
import { useLocation } from 'react-router-dom';

function Layout() {
  const location = useLocation();

  return (
    <ErrorBoundary
      resetKeys={[location.pathname]}
      onReset={() => refetch()}
    >
      <HalamanPaket />
    </ErrorBoundary>
  );
}
```

### C. Komponen kecil (fallback elemen ringkas)

Untuk bagian yang tidak kritis. Aman memakai elemen tanpa tombol.

```jsx
<ErrorBoundary fallback={<p className="muted">Widget gagal dimuat.</p>}>
  <WidgetStatistik />
</ErrorBoundary>
```

### D. Bagian penting (fallback function + tombol coba lagi)

Pakai bentuk function agar bisa memakai `reset`.

```jsx
<ErrorBoundary
  fallback={(error, reset) => (
    <div className="card-error" role="alert">
      <p>Daftar paket gagal dimuat.</p>
      <button type="button" onClick={reset}>
        Coba Lagi
      </button>
    </div>
  )}
>
  <DaftarPaket />
</ErrorBoundary>
```

### E. Fallback function dengan beberapa aksi

```jsx
import { Link } from 'react-router-dom';

<ErrorBoundary
  fallback={(error, reset) => (
    <div role="alert">
      <h2>Halaman tidak dapat ditampilkan</h2>
      <button type="button" onClick={reset}>Coba Lagi</button>
      <Link to="/">Kembali ke Beranda</Link>
    </div>
  )}
>
  <HalamanDetail />
</ErrorBoundary>
```

### F. Menampilkan pesan error saat development saja

```jsx
<ErrorBoundary
  fallback={(error, reset) => (
    <div role="alert">
      <p>Terjadi masalah.</p>
      {process.env.NODE_ENV === 'development' && (
        <pre>{error.message}</pre>
      )}
      <button type="button" onClick={reset}>Coba Lagi</button>
    </div>
  )}
>
  <HalamanPaket />
</ErrorBoundary>
```

### G. Bersarang (nested) di beberapa level

Error di satu bagian tidak menjatuhkan bagian lain.

```jsx
<ErrorBoundary>                      {/* level root: UI bawaan */}
  <Layout>
    <ErrorBoundary fallback={<p>Sidebar gagal dimuat.</p>}>
      <Sidebar />
    </ErrorBoundary>

    <ErrorBoundary>                  {/* level halaman: UI bawaan */}
      <Konten />
    </ErrorBoundary>
  </Layout>
</ErrorBoundary>
```

---

## 7. Cara Kerja Reset

Reset terjadi lewat dua jalur:

1. **Manual**: user klik tombol "Coba Lagi" (atau `reset` dari fallback function).
2. **Otomatis**: nilai di `resetKeys` berubah.

Keduanya memanggil `onReset` (kalau ada), lalu mengembalikan state ke `hasError: false` sehingga `children` dirender ulang.

**Penting:** reset hanya me-render ulang children. Kalau penyebab error masih ada (misalnya API masih gagal), error akan muncul lagi. Gunakan `onReset` untuk perbaikan nyata, misalnya refetch data.

---

## 8. Error Async (fetch, promise, setTimeout)

ErrorBoundary tidak menangkap error async. Agar tertangkap, lemparkan ulang saat render.

### Pola manual

```jsx
function useAsyncError() {
  const [, setState] = React.useState();
  return React.useCallback((error) => {
    setState(() => { throw error; });
  }, []);
}

function DaftarPaket() {
  const throwError = useAsyncError();

  React.useEffect(() => {
    fetchPaket().catch(throwError);
  }, [throwError]);

  // ...
}
```

### Dengan React Query

```jsx
const { data } = useQuery({
  queryKey: ['paket'],
  queryFn: fetchPaket,
  throwOnError: true, // v5. Di v4 gunakan: useErrorBoundary: true
});
```

Agar tombol "Coba Lagi" benar-benar mengulang request, gabungkan dengan reset query. Komponen `QueryBoundary` di project sudah memakai pola ini: `reset` hanya mengulang query yang error (bukan seluruh cache), lalu `onReset` kustom tetap dipanggil bila ada.

```jsx
// src/components/QueryBoundary.jsx
import { Suspense } from 'react';
import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { ErrorBoundary } from './ErrorBoundary';

export default function QueryBoundary({ children, fallback = null, errorFallback = null, onReset }) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          fallback={errorFallback}
          onReset={() => {
            reset();
            onReset?.();
          }}
        >
          <Suspense fallback={fallback}>{children}</Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
```

Catatan: dengan `useSuspenseQuery`, error otomatis dilempar ke boundary terdekat. Untuk `useQuery` biasa, aktifkan `throwOnError: true` (v5) agar error ikut tertangkap.

---

## 9. Error di Event Handler

Pakai `try/catch` biasa, bukan ErrorBoundary.

```jsx
function handleSubmit() {
  try {
    doSomething();
  } catch (error) {
    setErrorMessage('Gagal menyimpan data.');
  }
}
```

---

## 10. Kesalahan Umum

| Kesalahan | Akibat | Solusi |
|-----------|--------|--------|
| Fallback elemen tanpa tombol di bagian penting | User harus refresh halaman | Pakai fallback function + `reset` |
| Menampilkan `error.message` mentah ke user | Membingungkan dan bisa membocorkan detail internal | Pesan ramah; pesan teknis hanya saat development |
| Hanya satu ErrorBoundary di root | Error kecil menjatuhkan seluruh halaman | Tambah boundary di bagian-bagian penting |
| Tidak memakai `resetKeys` | Setelah pindah halaman, error tetap tampil | `resetKeys={[location.pathname]}` |
| `componentDidCatch` tidak melakukan apa-apa | Error tidak terlacak | Isi `onError` dengan Sentry/logging |
| Berharap boundary menangkap error `fetch` | Error async lolos | Lihat bagian 8 |

---

## 11. Checklist Pemakaian

- [ ] Ada ErrorBoundary di root aplikasi (UI bawaan)
- [ ] Root boundary berada di dalam `<Router>` agar `resetKeys={[location.pathname]}` berfungsi
- [ ] `onError` terhubung ke layanan logging (Sentry, dsb.)
- [ ] Halaman penuh memakai `resetKeys` bila ada navigasi
- [ ] `onReset` memicu refetch bila error berasal dari data
- [ ] Retry data memakai `QueryErrorResetBoundary` (reset hanya query yang error)
- [ ] Komponen kecil memakai fallback ringkas
- [ ] Bagian penting yang butuh retry memakai fallback **function** dengan tombol
- [ ] Pesan error teknis tidak ditampilkan ke user di production
- [ ] Error async dilempar ulang ke render (atau `throwOnError` aktif)

---

## 12. Alternatif: react-error-boundary

Kalau tidak ingin memelihara class sendiri:

```bash
npm install react-error-boundary
```

```jsx
import { ErrorBoundary } from 'react-error-boundary';

function Fallback({ error, resetErrorBoundary }) {
  return (
    <div role="alert">
      <p>Ada masalah.</p>
      <button onClick={resetErrorBoundary}>Coba lagi</button>
    </div>
  );
}

<ErrorBoundary
  FallbackComponent={Fallback}
  onReset={() => refetch()}
  resetKeys={[location.pathname]}
>
  <App />
</ErrorBoundary>
```

Library ini juga menyediakan hook `useErrorBoundary` untuk melempar error async ke boundary dengan mudah.
