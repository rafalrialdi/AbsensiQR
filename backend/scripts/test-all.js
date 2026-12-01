/**
 * Comprehensive API Test Suite
 * Tests all endpoints, auth guards, role guards, validations, and business rules
 */
const http = require('http');

const BASE_URL = 'http://localhost:3200/api';

let adminToken = '';
let userToken = '';
let testUserId = null;
let testShiftId = null;
let testHolidayId = null;
let testExceptionId = null;
let locationId = 1;
let locationQr = '';
let passed = 0;
let failed = 0;
const failures = [];

async function req(method, path, body = null, token = null, isFormData = false) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body && !isFormData) headers['Content-Type'] = 'application/json';

  const options = {
    method,
    headers,
  };
  if (body && !isFormData) {
    options.body = JSON.stringify(body);
  } else if (body && isFormData) {
    options.body = body;
  }

  const res = await fetch(`${BASE_URL}${path}`, options);
  const contentType = res.headers.get('content-type') || '';

  let data;
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    const buf = await res.arrayBuffer();
    data = { rawLength: buf.byteLength, contentType };
  }

  return { status: res.status, data, headers: res.headers };
}

function assert(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✅ ${name}`);
  } else {
    failed++;
    const msg = `❌ ${name}${detail ? ' — ' + detail : ''}`;
    console.log(`  ${msg}`);
    failures.push(msg);
  }
}

async function runTests() {
  console.log('\n🧪 MEMULAI UJI COBA BACKEND ABSENSI QR\n');

  // 1. HEALTH CHECK
  console.log('--- 1. Health Check ---');
  let r = await req('GET', '/health');
  assert('GET /api/health returns 200', r.status === 200 && r.data.status === 'ok');

  // 2. AUTH GUARD
  console.log('\n--- 2. Auth & Role Guards ---');
  r = await req('GET', '/auth/me');
  assert('GET /api/auth/me without token -> 401', r.status === 401);

  r = await req('GET', '/admin/dashboard');
  assert('GET /api/admin/dashboard without token -> 401', r.status === 401);

  // 3. LOGIN
  console.log('\n--- 3. Auth Login ---');
  r = await req('POST', '/auth/login', { nip_email: 'admin@absensi.com', password: 'wrongpassword' });
  assert('Login wrong password -> 401', r.status === 401);

  r = await req('POST', '/auth/login', { nip_email: 'admin@absensi.com', password: 'admin123' });
  assert('Login admin -> 200 + token', r.status === 200 && r.data.data?.token);
  adminToken = r.data.data?.token || '';

  r = await req('POST', '/auth/login', { nip_email: 'andi.pratama@perusahaan.co.id', password: 'user1234' });
  assert('Login user -> 200 + token', r.status === 200 && r.data.data?.token);
  userToken = r.data.data?.token || '';

  // Role guard: user accessing admin endpoint
  r = await req('GET', '/admin/dashboard', null, userToken);
  assert('User accessing /admin/dashboard -> 403', r.status === 403);

  // 4. AUTH ME
  console.log('\n--- 4. Auth /me ---');
  r = await req('GET', '/auth/me', null, adminToken);
  assert('GET /api/auth/me (admin) -> 200', r.status === 200 && r.data.data?.user?.role === 'admin', JSON.stringify(r.data));

  r = await req('GET', '/auth/me', null, userToken);
  assert('GET /api/auth/me (user) -> 200', r.status === 200 && r.data.data?.user?.role === 'user', JSON.stringify(r.data));

  // 5. PROFILE / PASSWORD VALIDATION
  console.log('\n--- 5. Profile / Password ---');
  r = await req('PUT', '/me/password', {
    password_lama: 'user1234',
    password_baru: '123',
    konfirmasi_password: '123',
  }, userToken);
  assert('PUT /api/me/password < 8 chars -> 422', r.status === 422, `got ${r.status}: ${JSON.stringify(r.data)}`);

  r = await req('PUT', '/me/password', {
    password_lama: 'salah',
    password_baru: 'passwordbaru123',
    konfirmasi_password: 'passwordbaru123',
  }, userToken);
  assert('PUT /api/me/password wrong old password -> 400/401', r.status === 400 || r.status === 401, `got ${r.status}: ${JSON.stringify(r.data)}`);

  // 6. ADMIN SHIFTS
  console.log('\n--- 6. Admin Shifts ---');
  r = await req('GET', '/admin/shifts', null, adminToken);
  assert('GET /api/admin/shifts -> 200 + seeded shifts', r.status === 200 && Array.isArray(r.data.data?.shifts) && r.data.data.shifts.length >= 3, JSON.stringify(r.data));

  r = await req('POST', '/admin/shifts', {
    nama: 'Shift Test ' + Date.now(),
    jam_masuk: '09:00',
    jam_pulang: '18:00',
    toleransi_menit: 15,
  }, adminToken);
  assert('POST /api/admin/shifts -> 201', r.status === 201 && r.data.data?.id, JSON.stringify(r.data));
  testShiftId = r.data.data?.id;

  if (testShiftId) {
    r = await req('PUT', `/admin/shifts/${testShiftId}`, {
      nama: 'Shift Test Edited ' + Date.now(),
      jam_masuk: '09:30',
      jam_pulang: '18:30',
      toleransi_menit: 10,
    }, adminToken);
    assert('PUT /api/admin/shifts/:id -> 200', r.status === 200, JSON.stringify(r.data));

    r = await req('PUT', `/admin/shifts/${testShiftId}/toggle`, {}, adminToken);
    assert('PUT /api/admin/shifts/:id/toggle -> 200', r.status === 200, JSON.stringify(r.data));
  }

  // 7. ADMIN LOCATIONS & QR
  console.log('\n--- 7. Admin Locations & QR ---');
  r = await req('GET', '/admin/locations', null, adminToken);
  assert('GET /api/admin/locations -> 200', r.status === 200 && Array.isArray(r.data.data?.locations) && r.data.data.locations.length >= 1, JSON.stringify(r.data));
  if (r.data.data?.locations?.length > 0) {
    locationId = r.data.data.locations[0].id;
    locationQr = r.data.data.locations[0].kode_qr;
  }

  r = await req('GET', `/admin/locations/${locationId}/qr`, null, adminToken);
  assert('GET /api/admin/locations/:id/qr -> 200 + QR image', r.status === 200 && r.data.data?.qr_image, JSON.stringify(r.data));

  r = await req('POST', `/admin/locations/${locationId}/regenerate`, {}, adminToken);
  assert('POST /api/admin/locations/:id/regenerate -> 200 + new kode_qr', r.status === 200 && r.data.data?.kode_qr && r.data.data.kode_qr !== locationQr, JSON.stringify(r.data));
  if (r.data.data?.kode_qr) locationQr = r.data.data.kode_qr;

  // 8. ADMIN SETTINGS
  console.log('\n--- 8. Admin Settings ---');
  r = await req('GET', '/admin/settings', null, adminToken);
  assert('GET /api/admin/settings -> 200', r.status === 200 && r.data.data?.durasi_sesi_menit, JSON.stringify(r.data));

  r = await req('PUT', '/admin/settings', { durasi_sesi_menit: 5 }, adminToken);
  assert('PUT /api/admin/settings out of range -> 422', r.status === 422, `got ${r.status}: ${JSON.stringify(r.data)}`);

  r = await req('PUT', '/admin/settings', { durasi_sesi_menit: 180 }, adminToken);
  assert('PUT /api/admin/settings valid -> 200', r.status === 200, JSON.stringify(r.data));

  // 9. ADMIN HOLIDAYS
  console.log('\n--- 9. Admin Holidays ---');
  r = await req('GET', '/admin/holidays', null, adminToken);
  assert('GET /api/admin/holidays -> 200', r.status === 200 && Array.isArray(r.data.data), JSON.stringify(r.data));

  r = await req('POST', '/admin/holidays', {
    tanggal: '2026-12-25',
    nama: 'Hari Natal Test',
    catatan: 'Libur nasional',
  }, adminToken);
  assert('POST /api/admin/holidays -> 201', r.status === 201 || r.status === 409, JSON.stringify(r.data));
  testHolidayId = r.data.data?.id;

  if (testHolidayId) {
    r = await req('PUT', `/admin/holidays/${testHolidayId}`, {
      tanggal: '2026-12-25',
      nama: 'Hari Natal Updated',
    }, adminToken);
    assert('PUT /api/admin/holidays/:id -> 200', r.status === 200, JSON.stringify(r.data));

    r = await req('DELETE', `/admin/holidays/${testHolidayId}`, null, adminToken);
    assert('DELETE /api/admin/holidays/:id -> 200', r.status === 200, JSON.stringify(r.data));
  }

  // 10. ADMIN USERS
  console.log('\n--- 10. Admin Users ---');
  r = await req('GET', '/admin/users', null, adminToken);
  assert('GET /api/admin/users -> 200', r.status === 200, JSON.stringify(r.data));

  const uniqueEmail = `testuser.${Date.now()}@perusahaan.co.id`;
  r = await req('POST', '/admin/users', {
    nama: 'Budi Test',
    nip_email: uniqueEmail,
    password: 'password123',
    role: 'user',
    tanggal_mulai: '2026-01-01',
    hari_kerja: [1, 2, 3, 4, 5],
    shift_default_id: 1,
    jabatan: 'Staff',
  }, adminToken);
  assert('POST /api/admin/users -> 201', r.status === 201 && r.data.data?.id, JSON.stringify(r.data));
  testUserId = r.data.data?.id;

  if (testUserId) {
    r = await req('GET', `/admin/users/${testUserId}`, null, adminToken);
    assert('GET /api/admin/users/:id -> 200', r.status === 200, JSON.stringify(r.data));

    r = await req('PUT', `/admin/users/${testUserId}`, {
      nama: 'Budi Test Updated',
      nip_email: uniqueEmail,
      role: 'user',
      tanggal_mulai: '2026-01-01',
      hari_kerja: [1, 2, 3, 4, 5],
      shift_default_id: 1,
    }, adminToken);
    assert('PUT /api/admin/users/:id -> 200', r.status === 200, JSON.stringify(r.data));

    r = await req('POST', `/admin/users/${testUserId}/reset-password`, {}, adminToken);
    assert('POST /api/admin/users/:id/reset-password -> 200 + temp password', r.status === 200 && (r.data.data?.temporary_password || r.data.data?.password), JSON.stringify(r.data));

    // 11. EXCEPTIONS & SWAP
    console.log('\n--- 11. Exceptions & Swap ---');
    r = await req('POST', `/admin/users/${testUserId}/exceptions`, {
      tanggal: '2026-12-20',
      tipe: 'masuk',
      shift_id: 1,
      catatan: 'Masuk lembur',
    }, adminToken);
    assert('POST /api/admin/users/:id/exceptions -> 201', r.status === 201, JSON.stringify(r.data));

    r = await req('GET', `/admin/users/${testUserId}/exceptions`, null, adminToken);
    assert('GET /api/admin/users/:id/exceptions -> 200', r.status === 200 && Array.isArray(r.data.data?.exceptions) && r.data.data.exceptions.length >= 1, JSON.stringify(r.data));
    testExceptionId = r.data.data?.exceptions?.[0]?.id;

    if (testExceptionId) {
      r = await req('DELETE', `/admin/users/${testUserId}/exceptions/${testExceptionId}`, null, adminToken);
      assert('DELETE /api/admin/users/:id/exceptions/:excId -> 200', r.status === 200, JSON.stringify(r.data));
    }

    r = await req('POST', `/admin/users/${testUserId}/swap`, {
      tanggal_libur: '2026-12-21',
      tanggal_masuk: '2026-12-27',
    }, adminToken);
    assert('POST /api/admin/users/:id/swap -> 201', r.status === 201 || r.status === 200, JSON.stringify(r.data));

    // Toggle aktif (deactivate test user)
    r = await req('POST', `/admin/users/${testUserId}/toggle-aktif`, {}, adminToken);
    assert('POST /api/admin/users/:id/toggle-aktif -> 200', r.status === 200, JSON.stringify(r.data));
  }

  // 12. SESSION
  console.log('\n--- 12. Attendance Session ---');
  r = await req('GET', '/admin/session', null, adminToken);
  assert('GET /api/admin/session -> 200', r.status === 200, JSON.stringify(r.data));

  r = await req('POST', '/admin/session/open', { lokasi_id: locationId }, adminToken);
  assert('POST /api/admin/session/open -> 200/201/409', r.status === 200 || r.status === 201 || r.status === 409, JSON.stringify(r.data));

  // 13. USER ATTENDANCE
  console.log('\n--- 13. User Attendance ---');
  r = await req('GET', '/attendance/day', null, userToken);
  assert('GET /api/attendance/day -> 200', r.status === 200, JSON.stringify(r.data));

  const currentMonth = new Date().toISOString().slice(0, 7);
  r = await req('GET', `/attendance/month?bulan=${currentMonth}`, null, userToken);
  assert('GET /api/attendance/month -> 200', r.status === 200, JSON.stringify(r.data));

  // 14. DASHBOARD & MANUAL ATTENDANCE
  console.log('\n--- 14. Dashboard & Manual Attendance ---');
  r = await req('GET', '/admin/dashboard', null, adminToken);
  assert('GET /api/admin/dashboard -> 200', r.status === 200 && r.data.data?.ringkasan !== undefined, JSON.stringify(r.data));

  // Get user id of Andi Pratama
  r = await req('GET', '/auth/me', null, userToken);
  const andiId = r.data.data?.user?.id;

  if (andiId) {
    r = await req('POST', '/admin/attendance/manual', {
      user_id: andiId,
      tanggal: '2026-11-28',
      shift_id: 1,
      status: 'Izin',
      catatan: 'Urusan keluarga (test)',
    }, adminToken);
    assert('POST /api/admin/attendance/manual -> 201 or 409', r.status === 201 || r.status === 409, JSON.stringify(r.data));
  }

  // Close session
  r = await req('POST', '/admin/session/close', { lokasi_id: locationId }, adminToken);
  assert('POST /api/admin/session/close -> 200 or 404', r.status === 200 || r.status === 404, JSON.stringify(r.data));

  // 15. REKAP & EXPORT
  console.log('\n--- 15. Rekap & Export ---');
  r = await req('GET', '/admin/rekap', null, adminToken);
  assert('GET /api/admin/rekap -> 200', r.status === 200, JSON.stringify(r.data));

  r = await req('GET', `/admin/rekap/ringkasan?bulan=${currentMonth}`, null, adminToken);
  assert('GET /api/admin/rekap/ringkasan -> 200', r.status === 200, JSON.stringify(r.data));

  r = await req('GET', `/admin/rekap/ringkasan/export?format=csv&bulan=${currentMonth}`, null, adminToken);
  assert('GET /api/admin/rekap/ringkasan/export?format=csv -> 200', r.status === 200, `status ${r.status}`);

  r = await req('GET', `/admin/rekap/ringkasan/export?format=xlsx&bulan=${currentMonth}`, null, adminToken);
  assert('GET /api/admin/rekap/ringkasan/export?format=xlsx -> 200', r.status === 200, `status ${r.status}`);

  // 16. CHAT REST
  console.log('\n--- 16. Chat REST ---');
  r = await req('GET', '/chat/messages', null, userToken);
  assert('GET /api/chat/messages (user) -> 200', r.status === 200, JSON.stringify(r.data));

  r = await req('GET', '/chat/unread', null, userToken);
  assert('GET /api/chat/unread (user) -> 200', r.status === 200, JSON.stringify(r.data));

  r = await req('GET', '/admin/conversations', null, adminToken);
  assert('GET /api/admin/conversations -> 200', r.status === 200, JSON.stringify(r.data));

  r = await req('GET', '/admin/chat/unread', null, adminToken);
  assert('GET /api/admin/chat/unread -> 200', r.status === 200, JSON.stringify(r.data));

  // SUMMARY
  console.log('\n========================================');
  console.log(`📊 HASIL UJI COBA: ${passed} LULUS, ${failed} GAGAL`);
  if (failures.length > 0) {
    console.log('\nDaftar kegagalan:');
    failures.forEach((f) => console.log(' ', f));
  }
  console.log('========================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Test runner error:', err);
  process.exit(1);
});
