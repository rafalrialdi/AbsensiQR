/**
 * Seed script: imports schema and creates initial admin
 * Run: npm run seed
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { generateRandomCode } = require('../utils/helpers');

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

      // Overwrite initial seeded location kode_qr with CSPRNG value
      const [seededLocs] = await connection.query('SELECT id FROM locations');
      for (const loc of seededLocs) {
        const csprngQr = generateRandomCode(24);
        await connection.query('UPDATE locations SET kode_qr = ? WHERE id = ?', [csprngQr, loc.id]);
      }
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
      const isProd = process.env.NODE_ENV === 'production';
      const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@absensi.com';
      let adminPassword = process.env.SEED_ADMIN_PASSWORD || '';

      if (isProd && adminPassword.length < 12) {
        throw new Error('SEED_ADMIN_PASSWORD minimal 12 karakter wajib diset di environment production.');
      }
      if (!adminPassword) {
        adminPassword = crypto.randomBytes(12).toString('base64url');
      }

      const passwordHash = await bcrypt.hash(adminPassword, 12);

      await connection.query(
        `INSERT INTO users (nama, nip_email, password_hash, role)
         VALUES (?, ?, ?, ?)`,
        ['Admin Utama', adminEmail, passwordHash, 'admin']
      );

      console.log('👤 Admin created:');
      console.log(`   NIP/Email : ${adminEmail}`);
      console.log('   Password  : [diset dari SEED_ADMIN_PASSWORD atau random CSPRNG; tidak dicetak ke log]\n');
    }

    // 3. Create a test user only in non-production when explicitly enabled
    if (process.env.NODE_ENV !== 'production' && process.env.SEED_DEMO_USER === 'true') {
      const [existingUsers] = await connection.query(
        "SELECT id FROM users WHERE role = 'user' LIMIT 1"
      );

      if (existingUsers.length > 0) {
        console.log('👤 Test user already exists, skipping\n');
      } else {
        const demoEmail = process.env.SEED_DEMO_EMAIL || 'karyawan.demo@perusahaan.local';
        const demoPassword = process.env.SEED_DEMO_PASSWORD || crypto.randomBytes(12).toString('base64url');
        const userData = {
          nama: 'Andi Pratama',
          nip_email: demoEmail,
          role: 'user',
          nik: 'KRY-2024-0001',
          jabatan: 'Staff IT',
          departemen: 'IT',
          penempatan: 'Kantor Pusat',
          atasan_langsung: 'Admin Utama',
        };

        const passwordHash = await bcrypt.hash(demoPassword, 12);

        const [shifts] = await connection.query(
          'SELECT id FROM shifts WHERE aktif = 1 LIMIT 1'
        );
        const shiftId = shifts.length > 0 ? shifts[0].id : null;

        await connection.query(
          `INSERT INTO users (nama, nip_email, password_hash, role,
           nik, jabatan, departemen, penempatan, atasan_langsung,
           tanggal_mulai, hari_kerja, shift_default_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?)`,
          [
            userData.nama, userData.nip_email, passwordHash, userData.role,
            userData.nik, userData.jabatan, userData.departemen,
            userData.penempatan, userData.atasan_langsung,
            JSON.stringify([1, 2, 3, 4, 5, 6]),
            shiftId,
          ]
        );

        console.log('👤 Demo user created (non-production):');
        console.log(`   NIP/Email : ${userData.nip_email}\n`);
      }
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
