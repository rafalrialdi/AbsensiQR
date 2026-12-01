# Graph Report - Absensi-QR  (2026-11-30)

## Corpus Check
- 67 files · ~126,237 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 1, .css 1)

## Summary
- 546 nodes · 1150 edges · 32 communities (26 shown, 6 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 101 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Spesifikasi Komponen
- package.json
- PRD: Web Absensi Berbasis Scan QR
- Panduan ErrorBoundary
- 3. Kode CSS yang Diimplementasikan
- Instruksi Project & Graphify
- Spesifikasi Responsif Login, Register, dan Lupa Password
- Standar Fluid Section TypoKu
- DESIGN.md
- absensi_qr_schema.sql
- Loading State: Skeleton Loader (Ghost Elements)
- Perintah untuk Agent: Setup TanStack Query (QueryClient + useQueryClient)
- Loading State untuk Semua Method Kecuali GET
- profileController.js
- ratelimi.md
- Middleware
- .oxlintrc.json
- React + Vite
- server.js
- backend/package.json
- attendanceController.js
- dependencies
- rateLimiter.js
- scripts
- sendError
- dayjs
- dotenv@^18.0.10
- @supabase/supabase-js
- multer
- uuid
- socket.io
- settingsController.js

## God Nodes (most connected - your core abstractions)
1. `sendError()` - 69 edges
2. `sendSuccess()` - 63 edges
3. `logAudit()` - 34 edges
4. `pool` - 21 edges
5. `getSignedUrl()` - 19 edges
6. `authenticate()` - 17 edges
7. `dayjs` - 17 edges
8. `Spesifikasi Komponen` - 17 edges
9. `submitAttendance()` - 15 edges
10. `express` - 15 edges

## Surprising Connections (you probably didn't know these)
- `6.2 Absensi (`/absensi`)` --references--> `statusHarian()`  [INFERRED]
  PRD-Web-Absensi-QR-FINAL.md → backend/utils/attendance.js
- `7.2 Dashboard (`/admin`)` --references--> `statusHarian()`  [INFERRED]
  PRD-Web-Absensi-QR-FINAL.md → backend/utils/attendance.js
- `Project Instructions` --conceptually_related_to--> `Absensi QR Design System`  [INFERRED]
  AGENTS.md → design.md
- `getDashboard()` --calls--> `sendError()`  [EXTRACTED]
  backend/controller/admin/dashboardController.js → backend/utils/response.js
- `getDashboard()` --calls--> `sendSuccess()`  [EXTRACTED]
  backend/controller/admin/dashboardController.js → backend/utils/response.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Attendance Status Encoding System** — design_token_status_absensi, design_warna_semantik, design_badge_status, design_tabel, design_aksesibilitas [EXTRACTED 1.00]
- **Responsive Shell Collapse Flow** — design_aturan_responsif, design_breakpoint, design_sidebar_admin, design_tabel, design_bottom_tab_bar [INFERRED 0.85]
- **Sticker & Pill Physical Visual Language** — design_bayangan_stiker, design_komponen_tombol, design_kartu, design_badge_status, design_kesan_prinsip_desain [INFERRED 0.85]

## Communities (32 total, 6 thin omitted)

### Community 0 - "Spesifikasi Komponen"
Cohesion: 0.09
Nodes (43): Absensi QR Design System, Aksen Utama (--sky), Aksesibilitas, Animasi & Transisi, Aturan Responsif, Avatar, Badge Status, Hard Sticker Shadows (+35 more)

### Community 1 - "package.json"
Cohesion: 0.09
Nodes (26): dependencies, react@^19.3.1, react-dom@^19.3.1, devDependencies, oxlint@^1.94.0, @types/react@^19.3.0, @types/react-dom@^19.3.0, vite@^8.4.0 (+18 more)

### Community 2 - "PRD: Web Absensi Berbasis Scan QR"
Cohesion: 0.06
Nodes (35): 10. Kebutuhan non-fungsional, 11. Rencana pengerjaan (fase), 12. Keputusan akhir dan batas versi 1, 1. Ringkasan, 2. Tujuan dan non-tujuan, 3. Peran pengguna, 4. Stack dan arsitektur, 5.1 Pengaturan sistem (tabel `settings`) (+27 more)

### Community 3 - "Panduan ErrorBoundary"
Cohesion: 0.08
Nodes (23): 10. Kesalahan Umum, 11. Checklist Pemakaian, 12. Alternatif: react-error-boundary, 1. Apa itu ErrorBoundary?, 2. Kode Komponen, 3. Props, 4. Alur Kerja `render()`, 5. Rekomendasi Praktis (+15 more)

### Community 4 - "3. Kode CSS yang Diimplementasikan"
Cohesion: 0.12
Nodes (16): 1. Kebutuhan Hero Section, 2. Rumus Tinggi Hero, 3.1 Background halaman, 3.2 Container, 3.3 Hero, 3.4 Grid, urutan mobile, dan tipografi, 3.5 Tombol, 3.6 Aksen dekoratif card editor (+8 more)

### Community 5 - "Instruksi Project & Graphify"
Cohesion: 0.40
Nodes (3): graph.json, graphify-out/GRAPH_REPORT.md, Project Instructions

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

### Community 13 - "profileController.js"
Cohesion: 0.10
Nodes (20): mysql, pool, { createClient }, supabase, bcrypt, login(), bcrypt, changePassword() (+12 more)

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
Nodes (14): cors@^2.8.6, helmet@^8.3.0, morgan@^1.12.1, app, cors, express, helmet, http (+6 more)

### Community 19 - "backend/package.json"
Cohesion: 0.15
Nodes (13): author, csv-stringify@^6.9.0, description, devDependencies, nodemon@^3.1.14, keywords, license, main (+5 more)

### Community 20 - "attendanceController.js"
Cohesion: 0.08
Nodes (51): getDashboard(), createManualAttendance(), closeSession(), getSessionStatus(), openSession(), getDay(), getMonth(), sharp (+43 more)

### Community 21 - "dependencies"
Cohesion: 0.12
Nodes (16): dependencies, bcryptjs@^3.0.3, exceljs@^4.4.0, express@^5.3.0, express-validator@^7.3.2, file-type@^16.5.4, jsonwebtoken@^9.0.3, mysql2@^3.26.0 (+8 more)

### Community 22 - "rateLimiter.js"
Cohesion: 0.29
Nodes (6): authLimiter, generalLimiter, passwordLimiter, rateLimit, express-rate-limit@^8.7.5, express-rate-limit

### Community 23 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, dev, seed, start

### Community 24 - "sendError"
Cohesion: 0.07
Nodes (68): getAdminUnreadCount(), getConversationAttachments(), getConversationMessages(), getConversations(), createException(), deleteException(), listExceptions(), swapSchedule() (+60 more)

### Community 40 - "settingsController.js"
Cohesion: 0.14
Nodes (15): deleteFotoAdminChat(), getSettings(), SETTING_VALIDATIONS, sharp, updateSettings(), uploadFotoAdminChat(), multer, storage (+7 more)

## Knowledge Gaps
- **4 isolated node(s):** `Breakpoint (mobile/tablet/desktop/wide)`, `JetBrains Mono`, `graph.json`, `graphify-out/GRAPH_REPORT.md`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 254 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `statusHarian()` connect `attendanceController.js` to `PRD: Web Absensi Berbasis Scan QR`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **What connects `Breakpoint (mobile/tablet/desktop/wide)`, `JetBrains Mono`, `graph.json` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Spesifikasi Komponen` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._
- **Why does `sendError()` connect `sendError` to `settingsController.js`, `attendanceController.js`, `profileController.js`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08817204301075268 - nodes in this community are weakly interconnected._
- **Should `PRD: Web Absensi Berbasis Scan QR` be split into smaller, more focused modules?**
  _Cohesion score 0.05555555555555555 - nodes in this community are weakly interconnected._
- **Should `Panduan ErrorBoundary` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._