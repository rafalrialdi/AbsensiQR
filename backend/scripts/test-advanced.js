/**
 * Advanced Integration Test:
 * 1. File Upload + Magic Bytes Security Validation + Supabase Storage
 * 2. Scan QR Attendance (GPS, Session, QR validation, Sharp + Supabase)
 * 3. Socket.IO Realtime Chat + Identity Hiding
 */
const sharp = require('sharp');
const { io } = require('socket.io-client');
const pool = require('../config/database');
const { getToday } = require('../utils/helpers');

const BASE_URL = 'http://localhost:3200/api';
const SOCKET_URL = 'http://localhost:3200';

let passed = 0;
let failed = 0;
const failures = [];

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

async function req(method, path, body = null, token = null, isFormData = false) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body && !isFormData) headers['Content-Type'] = 'application/json';

  const options = { method, headers };
  if (body && !isFormData) options.body = JSON.stringify(body);
  else if (body && isFormData) options.body = body;

  const res = await fetch(`${BASE_URL}${path}`, options);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log('\n🔬 MEMULAI UJI COBA LANJUTAN (UPLOAD, SCAN QR, SOCKET.IO)\n');

  // Login admin & user
  const adminLogin = await req('POST', '/auth/login', { nip_email: 'admin@absensi.com', password: 'admin123' });
  const adminToken = adminLogin.data.data.token;

  const userLogin = await req('POST', '/auth/login', { nip_email: 'andi.pratama@perusahaan.co.id', password: 'user1234' });
  const userToken = userLogin.data.data.token;

  // Create valid 100x100 JPEG buffer using sharp
  const validJpg = await sharp({
    create: { width: 100, height: 100, channels: 3, background: { r: 30, g: 120, b: 200 } }
  }).jpeg().toBuffer();

  // Fake EXE disguised as JPG (MZ header)
  const fakeExeBuffer = Buffer.from([0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

  // --- 1. FILE UPLOAD & MAGIC BYTES SECURITY ---
  console.log('--- 1. Upload & Validasi Magic Bytes ---');
  const formFake = new FormData();
  formFake.append('foto', new Blob([fakeExeBuffer], { type: 'image/jpeg' }), 'virus.jpg');
  let r = await req('PUT', '/me/foto', formFake, userToken, true);
  assert('Reject fake EXE renamed to .jpg on /me/foto -> 400', r.status === 400, `got ${r.status}: ${JSON.stringify(r.data)}`);

  const formValidFoto = new FormData();
  formValidFoto.append('foto', new Blob([validJpg], { type: 'image/jpeg' }), 'profil.jpg');
  r = await req('PUT', '/me/foto', formValidFoto, userToken, true);
  assert('Upload valid JPG to /me/foto -> 200 + signed URL', r.status === 200 && r.data.data?.foto_profil_url, `got ${r.status}: ${JSON.stringify(r.data)}`);

  const formChatFake = new FormData();
  formChatFake.append('file', new Blob([fakeExeBuffer], { type: 'application/pdf' }), 'malware.pdf');
  r = await req('POST', '/chat/upload', formChatFake, userToken, true);
  assert('Reject fake EXE renamed to .pdf on /chat/upload -> 400', r.status === 400, `got ${r.status}: ${JSON.stringify(r.data)}`);

  const formChatValid = new FormData();
  formChatValid.append('file', new Blob([validJpg], { type: 'image/jpeg' }), 'bukti.jpg');
  r = await req('POST', '/chat/upload', formChatValid, userToken, true);
  assert('Upload valid attachment on /chat/upload -> 200 + path', r.status === 200 && r.data.data?.path, `got ${r.status}: ${JSON.stringify(r.data)}`);

  // --- 2. ATTENDANCE SCAN QR ---
  console.log('\n--- 2. Submit Absensi Scan QR ---');
  // Get location info
  const locRes = await req('GET', '/admin/locations', null, adminToken);
  const loc = locRes.data.data.locations[0];

  // Pastikan user fixture memang dijadwalkan hari ini. Sebelumnya test selalu
  // mengasumsikan hari ini hari kerja, sehingga gagal setiap Minggu/libur.
  const today = getToday();
  const [scheduleResult] = await pool.query(
    `INSERT INTO schedule_exceptions (user_id, tanggal, tipe, shift_id, catatan)
     VALUES (?, ?, 'masuk', 1, 'Fixture test scan QR')
     ON DUPLICATE KEY UPDATE tipe = VALUES(tipe), shift_id = VALUES(shift_id), catatan = VALUES(catatan)`,
    [userLogin.data.data.user.id, today]
  );
  const testScheduleExceptionId = scheduleResult.insertId || null;

  // Ensure session is CLOSED before testing closed-session rejection
  await req('POST', '/admin/session/close', { lokasi_id: loc.id }, adminToken);

  // Test 2a: Submit while session is CLOSED
  const formClosed = new FormData();
  formClosed.append('kode_qr', loc.kode_qr);
  formClosed.append('shift_id', '1');
  formClosed.append('latitude', String(loc.latitude));
  formClosed.append('longitude', String(loc.longitude));
  formClosed.append('accuracy', '15');
  formClosed.append('foto', new Blob([validJpg], { type: 'image/jpeg' }), 'absen.jpg');
  r = await req('POST', '/attendance', formClosed, userToken, true);
  assert('Reject scan when session is CLOSED -> 400', r.status === 400, `got ${r.status}: ${JSON.stringify(r.data)}`);

  // Open session
  await req('POST', '/admin/session/open', { lokasi_id: loc.id }, adminToken);

  // Test 2b: Submit with INVALID QR
  const formBadQr = new FormData();
  formBadQr.append('kode_qr', 'KODE_SALAH_12345');
  formBadQr.append('shift_id', '1');
  formBadQr.append('latitude', String(loc.latitude));
  formBadQr.append('longitude', String(loc.longitude));
  formBadQr.append('accuracy', '15');
  formBadQr.append('foto', new Blob([validJpg], { type: 'image/jpeg' }), 'absen.jpg');
  r = await req('POST', '/attendance', formBadQr, userToken, true);
  assert('Reject scan with invalid QR -> 400', r.status === 400, `got ${r.status}: ${JSON.stringify(r.data)}`);

  // Test 2c: Submit OUTSIDE GPS radius (10 km away)
  const formFarGps = new FormData();
  formFarGps.append('kode_qr', loc.kode_qr);
  formFarGps.append('shift_id', '1');
  formFarGps.append('latitude', String(parseFloat(loc.latitude) + 0.1));
  formFarGps.append('longitude', String(loc.longitude));
  formFarGps.append('accuracy', '15');
  formFarGps.append('foto', new Blob([validJpg], { type: 'image/jpeg' }), 'absen.jpg');
  r = await req('POST', '/attendance', formFarGps, userToken, true);
  assert('Reject scan outside GPS radius -> 400', r.status === 400, `got ${r.status}: ${JSON.stringify(r.data)}`);

  // Test 2d: Submit VALID scan
  const formValidScan = new FormData();
  formValidScan.append('kode_qr', loc.kode_qr);
  formValidScan.append('shift_id', '1');
  formValidScan.append('latitude', String(loc.latitude));
  formValidScan.append('longitude', String(loc.longitude));
  formValidScan.append('accuracy', '15');
  formValidScan.append('foto', new Blob([validJpg], { type: 'image/jpeg' }), 'absen.jpg');
  r = await req('POST', '/attendance', formValidScan, userToken, true);
  assert('Valid scan QR -> 201 (or 409 if already attended today)', r.status === 201 || r.status === 409, `got ${r.status}: ${JSON.stringify(r.data)}`);

  // Test 2e: Duplicate scan same day
  const formDupScan = new FormData();
  formDupScan.append('kode_qr', loc.kode_qr);
  formDupScan.append('shift_id', '1');
  formDupScan.append('latitude', String(loc.latitude));
  formDupScan.append('longitude', String(loc.longitude));
  formDupScan.append('accuracy', '15');
  formDupScan.append('foto', new Blob([validJpg], { type: 'image/jpeg' }), 'absen.jpg');
  r = await req('POST', '/attendance', formDupScan, userToken, true);
  assert('Reject duplicate scan on same day -> 400/409', r.status === 400 || r.status === 409, `got ${r.status}: ${JSON.stringify(r.data)}`);

  // Close session cleanup
  await req('POST', '/admin/session/close', { lokasi_id: loc.id }, adminToken);
  if (testScheduleExceptionId) {
    await pool.query('DELETE FROM schedule_exceptions WHERE id = ?', [testScheduleExceptionId]);
  } else {
    await pool.query(
      "DELETE FROM schedule_exceptions WHERE user_id = ? AND tanggal = ? AND catatan = 'Fixture test scan QR'",
      [userLogin.data.data.user.id, today]
    );
  }

  // --- 3. SOCKET.IO REALTIME CHAT ---
  console.log('\n--- 3. Socket.IO Realtime Chat ---');
  await new Promise((resolve) => {
    const adminSocket = io(SOCKET_URL, { auth: { token: adminToken } });
    const userSocket = io(SOCKET_URL, { auth: { token: userToken } });

    let adminConnected = false;
    let userConnected = false;
    let userMsgReceivedByAdmin = false;
    let adminReplyReceivedByUser = false;
    let adminIdentityHidden = false;

    const timeout = setTimeout(() => {
      assert('Socket.IO connections', adminConnected && userConnected);
      assert('Admin receives user message realtime', userMsgReceivedByAdmin);
      assert('User receives admin reply realtime', adminReplyReceivedByUser);
      assert('Admin pengirim_id hidden from user', adminIdentityHidden);
      adminSocket.disconnect();
      userSocket.disconnect();
      resolve();
    }, 15000);

    adminSocket.on('connect', () => {
      adminConnected = true;
      tryStartChat();
    });

    userSocket.on('connect', () => {
      userConnected = true;
      tryStartChat();
    });

    adminSocket.on('message:new', (msg) => {
      if (msg.pengirim_role === 'user' && msg.isi === 'Halo admin test realtime!') {
        userMsgReceivedByAdmin = true;
        // Admin replies
        const replyClientId = 'adm-' + Date.now();
        adminSocket.emit('message:send', {
          conversation_id: msg.conversation_id,
          isi: 'Halo Andi, pesan diterima!',
          client_id: replyClientId,
        });
      }
    });

    userSocket.on('message:new', (msg) => {
      if (msg.pengirim_role === 'admin' && msg.isi === 'Halo Andi, pesan diterima!') {
        adminReplyReceivedByUser = true;
        adminIdentityHidden = msg.pengirim_id === undefined;

        clearTimeout(timeout);
        assert('Socket.IO connections', adminConnected && userConnected);
        assert('Admin receives user message realtime', userMsgReceivedByAdmin);
        assert('User receives admin reply realtime', adminReplyReceivedByUser);
        assert('Admin pengirim_id hidden from user', adminIdentityHidden);
        adminSocket.disconnect();
        userSocket.disconnect();
        resolve();
      }
    });

    let started = false;
    function tryStartChat() {
      if (!started && adminConnected && userConnected) {
        started = true;
        const clientId = 'usr-' + Date.now();
        userSocket.emit('message:send', {
          isi: 'Halo admin test realtime!',
          client_id: clientId,
        }, (ack) => {
          assert('User message:send ack received', ack && ack.success === true && !!ack.id);
        });
      }
    }
  });

  console.log('\n========================================');
  console.log(`📊 HASIL UJI LANJUTAN: ${passed} LULUS, ${failed} GAGAL`);
  if (failures.length > 0) {
    failures.forEach((f) => console.log(' ', f));
  }
  console.log('========================================\n');

  await pool.end();
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Error:', err);
  pool.end().finally(() => process.exit(1));
});
