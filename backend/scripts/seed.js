/**
 * Seed script: imports schema and creates initial admin
 * Run: npm run seed
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const pool = require('../config/database');

async function seed() {
  const connection = await pool.getConnection();

  try {
    console.log('🔄 Starting database seed...\n');

    // 1. Import schema SQL
    const schemaPath = path.join(__dirname, '../../absensi_qr_schema.sql');

    if (fs.existsSync(schemaPath)) {
      console.log('📄 Importing schema from absensi_qr_schema.sql...');
      const rawSql = fs.readFileSync(schemaPath, 'utf8');

      // Remove line comments (-- ...) and CREATE DATABASE / USE statements
      const cleanedSql = rawSql
        .split('\n')
        .filter((line) => {
          const trimmed = line.trim();
          return !trimmed.startsWith('--') &&
                 !trimmed.toUpperCase().startsWith('CREATE DATABASE') &&
                 !trimmed.toUpperCase().startsWith('USE ');
        })
        .join('\n');

      // Split by semicolons
      const statements = cleanedSql
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      for (const statement of statements) {
        try {
          await connection.query(statement);
        } catch (err) {
          if (
            err.code === 'ER_TABLE_EXISTS_ERROR' ||
            err.code === 'ER_DUP_ENTRY'
          ) {
            // Skip silently
          } else {
            console.warn(`  ⚠️  Error on statement: ${err.message}`);
          }
        }
      }

      // Verify tables exist
      const [tables] = await connection.query('SHOW TABLES');
      console.log(`  ✅ Schema imported (${tables.length} tables in ${process.env.DB_NAME})\n`);
    } else {
      console.log('  ⚠️  Schema file not found, skipping import\n');
    }

    // 2. Check if admin already exists
    const [admins] = await connection.query(
      "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
    );

    if (admins.length > 0) {
      console.log('👤 Admin already exists, skipping admin creation\n');
    } else {
      // Create initial admin
      const adminData = {
        nama: 'Admin Utama',
        nip_email: 'admin@absensi.com',
        password: 'admin123',
        role: 'admin',
      };

      const passwordHash = await bcrypt.hash(adminData.password, 12);

      await connection.query(
        `INSERT INTO users (nama, nip_email, password_hash, role, wajib_ganti_password)
         VALUES (?, ?, ?, ?, 1)`,
        [adminData.nama, adminData.nip_email, passwordHash, adminData.role]
      );

      console.log('👤 Admin created:');
      console.log(`   NIP/Email : ${adminData.nip_email}`);
      console.log(`   Password  : ${adminData.password}`);
      console.log(`   ⚠️  Ganti password setelah login pertama!\n`);
    }

    // 3. Create a test user
    const [existingUsers] = await connection.query(
      "SELECT id FROM users WHERE role = 'user' LIMIT 1"
    );

    if (existingUsers.length > 0) {
      console.log('👤 Test user already exists, skipping\n');
    } else {
      const userData = {
        nama: 'Andi Pratama',
        nip_email: 'andi.pratama@perusahaan.co.id',
        password: 'user1234',
        role: 'user',
        nik: 'KRY-2024-0001',
        jabatan: 'Staff IT',
        departemen: 'IT',
        penempatan: 'Kantor Pusat',
        atasan_langsung: 'Admin Utama',
      };

      const passwordHash = await bcrypt.hash(userData.password, 12);

      // Get first active shift
      const [shifts] = await connection.query(
        'SELECT id FROM shifts WHERE aktif = 1 LIMIT 1'
      );
      const shiftId = shifts.length > 0 ? shifts[0].id : null;

      await connection.query(
        `INSERT INTO users (nama, nip_email, password_hash, role, wajib_ganti_password,
         nik, jabatan, departemen, penempatan, atasan_langsung,
         tanggal_mulai, hari_kerja, shift_default_id)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, CURDATE(), ?, ?)`,
        [
          userData.nama, userData.nip_email, passwordHash, userData.role,
          userData.nik, userData.jabatan, userData.departemen,
          userData.penempatan, userData.atasan_langsung,
          JSON.stringify([1, 2, 3, 4, 5, 6]), // Senin-Sabtu
          shiftId,
        ]
      );

      console.log('👤 Test user created:');
      console.log(`   NIP/Email : ${userData.nip_email}`);
      console.log(`   Password  : ${userData.password}`);
      console.log(`   NIK       : ${userData.nik}\n`);
    }

    console.log('✅ Seed completed successfully!');
  } catch (error) {
    console.error('❌ Seed failed:', error.message);
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

seed().catch(() => process.exit(1));
