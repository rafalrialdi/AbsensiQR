# Perintah untuk Agent: Setup TanStack Query (QueryClient + useQueryClient)

## Perintah
Atur pengambilan data di proyek **React JS** yang sudah ada (jangan buat proyek baru) memakai **TanStack Query** dengan aturan berikut. Ikuti aturan dan kode di bawah apa adanya.

1. `staleTime: Infinity`. Data tidak pernah dianggap basi, jadi tidak ada refetch otomatis.
2. `gcTime: 5 menit`.
3. Semua request **GET** memakai `fetch(..., { cache: "no-cache" })`.
4. Semua request **selain GET** (POST, PUT, PATCH, DELETE) **langsung memicu `invalidateQueries`** begitu sukses, sehingga GET diambil ulang.
5. Data **tidak hilang saat halaman di-refresh** (cache disimpan ke `localStorage`).
6. Setelah halaman di-refresh dan cache dipulihkan, aplikasi **bertanya ke server** (GET ulang) supaya data tidak basi.
7. buat querycache onerror dan mutationcache onerror di queryclient yang isinya kalau menerima status 401 maka dia akan remove item semuanya sampe ga bersisah lalu navigate ke login  

Gunakan `useQuery` atau `useSuspenseQuery` untuk GET, dan `useMutation` untuk non-GET. Gunakan `useQueryClient` bila perlu mengakses client di komponen/hook. Tanpa library tambahan selain yang disebut di bawah. Teks antarmuka dalam Bahasa Indonesia.

## Paket yang diinstal
```bash
npm i @tanstack/react-query @tanstack/react-query-persist-client @tanstack/query-sync-storage-persister
```
kalau misal sudah di download di project librarynya maka ga usah di download lagi, download jika ada librarya yang gak ada 
## File yang dibuat/diubah
```
src/main.jsx                  (QueryClient + persist)
src/lib/api.js                (helper fetch)
src/hooks/useCards.js         (contoh GET)
src/hooks/useCardMutations.js (contoh POST/PUT/DELETE)
```
Jika proyek memakai TypeScript, gunakan `.ts`/`.tsx` dan beri tipe pada data.

struktur file ini ga wajib di ikuti, sesuaikan aja dengan project, kalau misal di project ga ada card maka jangan di namain card atau kalau emang ga ada cardnya ya di sesuaikan aja di project dia dalam berbentuk apa tampilannya

---

## 1. `src/lib/api.js`: helper fetch
- **GET** selalu memakai `cache: "no-cache"`.
- Non-GET mengirim JSON dan **tidak** perlu opsi `cache`.
- Lempar error bila `!res.ok` (agar `useQuery`/`useMutation`/ErrorBoundary bisa menangkapnya).
- Tangani respons tanpa body (status 204).

```js
const BASE_URL = "/api";

export async function api(path, { method = "GET", body } = {}) {
  const isGet = method === "GET";

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    ...(isGet ? { cache: "no-cache" } : {}), // no-cache hanya untuk GET
  });

  if (!res.ok) throw new Error(`Request gagal (${res.status})`);
  if (res.status === 204) return null;
  return res.json();
}
```

## 2. `src/main.jsx`: QueryClient, invalidate otomatis, dan persist

Aturan:
- Pasang `staleTime: Infinity` dan `gcTime` 5 menit di `defaultOptions.queries`.
- Gunakan `MutationCache` dengan `onSuccess` yang memanggil `queryClient.invalidateQueries()`. Dengan begitu **setiap mutation (semua method selain GET) otomatis memicu GET ulang** tanpa perlu menulis ulang di tiap mutation.
- Mutation boleh menentukan query mana yang di-invalidate lewat `meta: { invalidates: [["cards"]] }`. Jika tidak ada `meta`, semua query di-invalidate.
- Return promise dari `invalidateQueries` agar status `isPending` mutation tetap aktif sampai data baru terambil.
- Gunakan `PersistQueryClientProvider` dengan `localStorage`.
- `maxAge` pada persister **tidak boleh lebih besar dari `gcTime`** (samakan, yaitu 5 menit).
- Karena `staleTime: Infinity`, data hasil pemulihan dianggap segar dan **tidak akan di-GET ulang sendiri**. Maka pada `onSuccess` provider (setelah cache dipulihkan), panggil `invalidateQueries()` agar aplikasi bertanya ke server.

```jsx
import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, MutationCache } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import App from "./App";

const FIVE_MINUTES = 1000 * 60 * 5;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Infinity,   // tidak pernah basi, tidak refetch otomatis
      gcTime: FIVE_MINUTES,  // dibuang dari cache 5 menit setelah tidak dipakai
    },
  },
  mutationCache: new MutationCache({
    // Semua mutation (POST/PUT/PATCH/DELETE) yang sukses langsung memicu GET ulang
    onSuccess: (_data, _variables, _context, mutation) => {
      const keys = mutation.meta?.invalidates;
      if (keys?.length) {
        return Promise.all(
          keys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
        );
      }
      return queryClient.invalidateQueries();
    },
  }),
});

const persister = createSyncStoragePersister({
  storage: window.localStorage,
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <PersistQueryClientProvider
    client={queryClient}
    persistOptions={{
      persister,
      maxAge: FIVE_MINUTES, // harus <= gcTime
      buster: "v1",         // ubah nilainya untuk membuang cache lama
    }}
    onSuccess={() => {
      // Cache selesai dipulihkan setelah refresh -> tanya server ada data baru atau tidak
      queryClient.invalidateQueries();
    }}
  >
    <App />
  </PersistQueryClientProvider>
);
```

## 3. `src/hooks/useCards.js`: contoh GET
```jsx
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

export const cardsKey = ["cards"];

export function useCards() {
  return useQuery({
    queryKey: cardsKey,
    queryFn: () => api("/cards"), // GET -> otomatis cache: "no-cache"
  });
}
```
Jika proyek memakai `useSuspenseQuery`, ganti `useQuery` dengan `useSuspenseQuery`, lalu bungkus komponen dengan `<Suspense>` dan `<ErrorBoundary>`. Konfigurasi lainnya tidak berubah.

## 4. `src/hooks/useCardMutations.js`: contoh non-GET
Tidak perlu menulis `invalidateQueries` manual, karena sudah ditangani `MutationCache`. Cukup beri `meta` agar hanya query terkait yang di-GET ulang.

```jsx
import { useMutation } from "@tanstack/react-query";
import { api } from "../lib/api";

const meta = { invalidates: [["cards"]] };

export function useCardMutations() {
  const addCard = useMutation({
    mutationFn: (card) => api("/cards", { method: "POST", body: card }),
    meta,
  });

  const updateCard = useMutation({
    mutationFn: ({ id, ...data }) =>
      api(`/cards/${id}`, { method: "PUT", body: data }),
    meta,
  });

  const deleteCard = useMutation({
    mutationFn: (id) => api(`/cards/${id}`, { method: "DELETE" }),
    meta,
  });

  return { addCard, updateCard, deleteCard };
}
```

Pemakaian di komponen:
```jsx
const { addCard } = useCardMutations();
<button onClick={() => addCard.mutate({ title: "Baru" })}>Tambah</button>
```

---

## Alur kerja yang harus dihasilkan
```
Buka halaman pertama kali
   └─ GET (cache: "no-cache") → masuk cache → tersimpan ke localStorage → tampil

Refresh halaman (F5)
   └─ cache dipulihkan dari localStorage → data langsung tampil (tanpa kosong)
      └─ onSuccess provider → invalidateQueries → GET ulang ke server
         └─ ada data baru → layar update otomatis

User melakukan POST / PUT / PATCH / DELETE
   └─ sukses → MutationCache.onSuccess → invalidateQueries → GET ulang → layar update

Pindah halaman
   └─ query tidak dipakai → hitungan gcTime 5 menit mulai
      ├─ kembali < 5 menit : tampil dari cache
      └─ kembali > 5 menit : cache dihapus, GET dari awal
```

## Catatan penting
- **`maxAge` ≤ `gcTime`.** Dengan `gcTime` 5 menit, persist efektif bertahan 5 menit. Jika ingin data bertahan lebih lama setelah refresh (misalnya 24 jam), naikkan **kedua** nilai itu bersamaan.
- **`staleTime: Infinity` berarti tidak ada refetch otomatis** (focus, mount, reconnect). Pemicu GET ulang hanya: mutation sukses, pemulihan cache setelah refresh, dan pemanggilan `invalidateQueries` manual.
- **Perubahan dari user lain** tidak terdeteksi tanpa pemicu tambahan (SSE/WebSocket/polling). Jika dibutuhkan, panggil `queryClient.invalidateQueries({ queryKey: ["cards"] })` dari event tersebut lewat `useQueryClient()`.
- **Keamanan.** Data di `localStorage` bisa dibaca siapa pun yang memakai browser itu. Jangan simpan data sensitif. Kosongkan cache saat logout dengan `queryClient.clear()` lalu `persister.removeClient()`.
- **`no-cache` bukan `no-store`.** Browser boleh menyimpan salinan tetapi wajib memvalidasi ke server dulu.

## Kriteria selesai
- [ ] `staleTime` bernilai `Infinity` dan `gcTime` 5 menit di `QueryClient`
- [ ] Semua GET memakai `cache: "no-cache"` lewat helper `api`
- [ ] Semua non-GET yang sukses memicu `invalidateQueries` otomatis (via `MutationCache`)
- [ ] Data tetap tampil setelah halaman di-refresh
- [ ] Setelah refresh, aplikasi tetap bertanya ke server (GET ulang) dan layar ter-update bila ada data baru
- [ ] `maxAge` persister tidak lebih besar dari `gcTime`
- [ ] Tidak ada warning/error di console, `npm run dev` berjalan normal

Setelah selesai, jelaskan singkat (maksimal 5 baris) di file mana letak `staleTime`/`gcTime`, `no-cache`, pemicu `invalidateQueries`, dan persist.


buatlah perintahnya seperti yang ada di md ini, untuk isi kodenya atau struktur filenya itu hanya referensi, di sesuaikan aja dengan project saya saat ini untuk kodenya, yang dimana kita pakai usesuspensiquery maka pakai itu tapi untuk hasil output atau perintah harus sama sesuai dengan yang ada di md