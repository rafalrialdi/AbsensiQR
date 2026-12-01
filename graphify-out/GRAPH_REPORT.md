# Graph Report - Absensi-QR  (2026-12-01)

## Corpus Check
- 95 files · ~149,269 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 1, .css 1)

## Summary
- 686 nodes · 1587 edges · 39 communities (31 shown, 8 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 110 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Spesifikasi Komponen
- cors
- PRD: Web Absensi Berbasis Scan QR
- express-rate-limit
- 3. Kode CSS yang Diimplementasikan
- csv-stringify
- Spesifikasi Responsif Login, Register, dan Lupa Password
- Standar Fluid Section TypoKu
- DESIGN.md
- absensi_qr_schema.sql
- Loading State: Skeleton Loader (Ghost Elements)
- Perintah untuk Agent: Setup TanStack Query (QueryClient + useQueryClient)
- Loading State untuk Semua Method Kecuali GET
- fileValidation.js
- ratelimi.md
- Middleware
- .oxlintrc.json
- React + Vite
- server.js
- backend/package.json
- Panduan ErrorBoundary
- dependencies
- AdminLayout.jsx
- scripts
- sendError
- dotenv@^18.0.10
- exceljs
- frontend/package.json
- file-type
- jsonwebtoken
- supabase.js
- App.jsx
- api
- socket.io
- react
- devDependencies
- scripts
- test-advanced.js
- authenticate.js

## God Nodes (most connected - your core abstractions)
1. `sendError()` - 74 edges
2. `sendSuccess()` - 66 edges
3. `logAudit()` - 34 edges
4. `api()` - 28 edges
5. `react` - 25 edges
6. `pool` - 22 edges
7. `dayjs` - 22 edges
8. `authenticate()` - 18 edges
9. `TableSkeleton()` - 18 edges
10. `getSignedUrl()` - 17 edges

## Surprising Connections (you probably didn't know these)
- `6.2 Absensi (`/absensi`)` --references--> `statusHarian()`  [INFERRED]
  PRD-Web-Absensi-QR-FINAL.md → backend/utils/attendance.js
- `7.2 Dashboard (`/admin`)` --references--> `statusHarian()`  [INFERRED]
  PRD-Web-Absensi-QR-FINAL.md → backend/utils/attendance.js
- `Panduan ErrorBoundary` --references--> `ErrorBoundary`  [INFERRED]
  frontend.md/errorboundary.md → frontend/src/components/ErrorBoundary.jsx
- `adminOnly()` --calls--> `sendError()`  [EXTRACTED]
  backend/middleware/adminOnly.js → backend/utils/response.js
- `authenticate()` --calls--> `sendError()`  [EXTRACTED]
  backend/middleware/authenticate.js → backend/utils/response.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Attendance Status Encoding System** — design_token_status_absensi, design_warna_semantik, design_badge_status, design_tabel, design_aksesibilitas [EXTRACTED 1.00]
- **Responsive Shell Collapse Flow** — design_aturan_responsif, design_breakpoint, design_sidebar_admin, design_tabel, design_bottom_tab_bar [INFERRED 0.85]
- **Sticker & Pill Physical Visual Language** — design_bayangan_stiker, design_komponen_tombol, design_kartu, design_badge_status, design_kesan_prinsip_desain [INFERRED 0.85]

## Communities (39 total, 8 thin omitted)

### Community 0 - "Spesifikasi Komponen"
Cohesion: 0.07
Nodes (46): graph.json, graphify-out/GRAPH_REPORT.md, Project Instructions, Absensi QR Design System, Aksen Utama (--sky), Aksesibilitas, Animasi & Transisi, Aturan Responsif (+38 more)

### Community 2 - "PRD: Web Absensi Berbasis Scan QR"
Cohesion: 0.06
Nodes (35): 10. Kebutuhan non-fungsional, 11. Rencana pengerjaan (fase), 12. Keputusan akhir dan batas versi 1, 1. Ringkasan, 2. Tujuan dan non-tujuan, 3. Peran pengguna, 4. Stack dan arsitektur, 5.1 Pengaturan sistem (tabel `settings`) (+27 more)

### Community 4 - "3. Kode CSS yang Diimplementasikan"
Cohesion: 0.12
Nodes (16): 1. Kebutuhan Hero Section, 2. Rumus Tinggi Hero, 3.1 Background halaman, 3.2 Container, 3.3 Hero, 3.4 Grid, urutan mobile, dan tipografi, 3.5 Tombol, 3.6 Aksen dekoratif card editor (+8 more)

### Community 6 - "Spesifikasi Responsif Login, Register, dan Lupa Password"
Cohesion: 0.12
Nodes (16): 1. Prinsip Responsif, 2.1 Login, 2.2 Register, 2.3 Lupa Password, Cek Email, dan Reset Password, 2. Ukuran Desktop Acuan 1440px, 3.1 Login, 3.2 Register, 3.3 Lupa Password, Cek Email, dan Reset Password (+8 more)

### Community 7 - "Standar Fluid Section TypoKu"
Cohesion: 0.13
Nodes (14): 10. Checklist Implementasi, 1. Tujuan, 2. Rumus `clamp()`, 3. Fluid Typography, 4. Fluid Spacing, 5. Container Responsive, 6. Tinggi Satu Layar, 7. Breakpoint (+6 more)

### Community 8 - "DESIGN.md"
Cohesion: 0.15
Nodes (12): Brand & Style, Buttons, Cards & Floating Auth Container, Colors, Components, Elevation & Depth, Input Fields & Controls, Layout & Spacing (+4 more)

### Community 9 - "absensi_qr_schema.sql"
Cohesion: 0.35
Nodes (11): attendance_sessions, attendances, audit_logs, conversations, holidays, locations, messages, schedule_exceptions (+3 more)

### Community 10 - "Loading State: Skeleton Loader (Ghost Elements)"
Cohesion: 0.17
Nodes (11): 1. Prinsip Utama, 2. Kapan Dipakai, 3. Spesifikasi Visual, 4. CSS Shimmer, 5. Contoh Komponen (React), 6. Penggunaan dengan Data Fetching, 7. Aturan Penggunaan, 8. Aksesibilitas (+3 more)

### Community 11 - "Perintah untuk Agent: Setup TanStack Query (QueryClient + useQueryClient)"
Cohesion: 0.17
Nodes (11): 1. `src/lib/api.js`: helper fetch, 2. `src/main.jsx`: QueryClient, invalidate otomatis, dan persist, 3. `src/hooks/useCards.js`: contoh GET, 4. `src/hooks/useCardMutations.js`: contoh non-GET, Alur kerja yang harus dihasilkan, Catatan penting, File yang dibuat/diubah, Kriteria selesai (+3 more)

### Community 12 - "Loading State untuk Semua Method Kecuali GET"
Cohesion: 0.25
Nodes (7): Aturan Wajib, Catatan Tambahan, Checklist Pengujian, Contoh: React (Hook Reusable), CSS Standar, Loading State untuk Semua Method Kecuali GET, Tujuan

### Community 13 - "fileValidation.js"
Cohesion: 0.11
Nodes (14): bcrypt, fs, path, ALLOWED_ATTACHMENT_EXTENSIONS, ALLOWED_ATTACHMENT_TYPES, ALLOWED_DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_TYPES, ALLOWED_IMAGE_EXTENSIONS (+6 more)

### Community 14 - "ratelimi.md"
Cohesion: 0.29
Nodes (6): 3.2 Autentikasi (`authLimiter`), 4. Format Respon Saat Melebihi Batas (HTTP 429), 5. Standar Header HTTP yang Dikirimkan, Global Limiter (`generalLimiter`), Pemasangan pada Route / Endpoint, Rekomendasi Penanganan di Sisi Frontend

### Community 15 - "Middleware"
Cohesion: 0.33
Nodes (5): adminOnly, authenticate, Contoh penggunaan, Middleware, validate

### Community 16 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 17 - "React + Vite"
Cohesion: 0.50
Nodes (3): Expanding the Oxlint configuration, React Compiler, React + Vite

### Community 18 - "server.js"
Cohesion: 0.12
Nodes (17): assert(), failures, http, req(), runTests(), app, cors, express (+9 more)

### Community 19 - "backend/package.json"
Cohesion: 0.16
Nodes (13): author, description, devDependencies, nodemon@^3.1.14, socket.io-client@^4.8.4, socket.io-client, keywords, license (+5 more)

### Community 20 - "Panduan ErrorBoundary"
Cohesion: 0.08
Nodes (23): 10. Kesalahan Umum, 11. Checklist Pemakaian, 12. Alternatif: react-error-boundary, 1. Apa itu ErrorBoundary?, 2. Kode Komponen, 3. Props, 4. Alur Kerja `render()`, 5. Rekomendasi Praktis (+15 more)

### Community 21 - "dependencies"
Cohesion: 0.11
Nodes (18): dependencies, bcryptjs@^3.0.3, dayjs@^1.11.23, express@^5.3.0, express-validator@^7.3.2, helmet@^8.3.0, morgan@^1.12.1, multer@^2.5.0 (+10 more)

### Community 22 - "AdminLayout.jsx"
Cohesion: 0.24
Nodes (15): AdminLayout(), PAGE_TITLES, AnimatedHeading, Logo(), clearAuthSession(), getAuthToken(), getAuthUser(), setAuthSession() (+7 more)

### Community 23 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, dev, seed, start

### Community 24 - "sendError"
Cohesion: 0.07
Nodes (94): mysql, pool, getAdminUnreadCount(), getConversationAttachments(), getConversationMessages(), getConversations(), getDashboard(), createException() (+86 more)

### Community 27 - "frontend/package.json"
Cohesion: 0.08
Nodes (35): dependencies, gsap@^3.15.1, @hookform/resolvers@^7.0.10, lenis@^1.3.29, lucide-react@^1.85.0, react@^19.3.1, react-dom@^19.3.1, react-error-boundary@^6.1.6 (+27 more)

### Community 30 - "supabase.js"
Cohesion: 0.40
Nodes (4): { createClient }, supabase, @supabase/supabase-js@^2.119.2, @supabase/supabase-js

### Community 31 - "App.jsx"
Cohesion: 0.16
Nodes (18): AccountPage, AdminLayout, App(), ChatPage, DashboardPage, HolidaysPage, LocationsPage, LoginPage (+10 more)

### Community 32 - "api"
Cohesion: 0.24
Nodes (17): Skeleton(), TableSkeleton(), useRowAnimation(), api(), ApiError, ChatPage(), HolidaysPage(), LocationsPage() (+9 more)

### Community 34 - "react"
Cohesion: 0.25
Nodes (10): AnimatedCounter, STATUS_STYLES, StatusBadge, downloadFile(), AVATAR_PALETTES, DashboardPage(), formatDuration(), getCurrentMonth() (+2 more)

### Community 35 - "devDependencies"
Cohesion: 0.15
Nodes (13): @tailwindcss/vite@^4.3.5, devDependencies, oxlint@^1.94.0, @types/react@^19.3.0, @types/react-dom@^19.3.0, vite@^8.4.0, @vitejs/plugin-react@^6.3.0, oxlint (+5 more)

### Community 36 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, preview

### Community 37 - "test-advanced.js"
Cohesion: 0.25
Nodes (9): sharp@^0.35.6, assert(), failures, { io }, req(), run(), tryStartChat(), sharp (+1 more)

### Community 40 - "authenticate.js"
Cohesion: 0.06
Nodes (46): adminOnly(), authenticate(), authLimiter, generalLimiter, passwordLimiter, rateLimit, multer, storage (+38 more)

## Knowledge Gaps
- **4 isolated node(s):** `Breakpoint (mobile/tablet/desktop/wide)`, `JetBrains Mono`, `graph.json`, `graphify-out/GRAPH_REPORT.md`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 266 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `sharp` connect `test-advanced.js` to `sendError`, `backend/package.json`?**
  _High betweenness centrality (0.263) - this node is a cross-community bridge._
- **What connects `Breakpoint (mobile/tablet/desktop/wide)`, `JetBrains Mono`, `graph.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Spesifikasi Komponen` be split into smaller, more focused modules?**
  _Cohesion score 0.07450980392156863 - nodes in this community are weakly interconnected._
- **Why does `statusHarian()` connect `sendError` to `PRD: Web Absensi Berbasis Scan QR`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Should `PRD: Web Absensi Berbasis Scan QR` be split into smaller, more focused modules?**
  _Cohesion score 0.05555555555555555 - nodes in this community are weakly interconnected._
- **Why does `ErrorBoundary` connect `App.jsx` to `Panduan ErrorBoundary`, `AdminLayout.jsx`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `3. Kode CSS yang Diimplementasikan` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._