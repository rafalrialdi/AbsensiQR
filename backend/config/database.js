const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT, 10),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '+00:00',
  dateStrings: ['DATE'],
  charset: 'utf8mb4',
});

// Pastikan setiap koneksi sesi MySQL menggunakan UTC agar NOW() dan DATE_ADD konsisten
pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

pool.getConnection()
  .then((connection) => {
    console.log('✅ Database tersambung');
    connection.release();
  })
  .catch((err) => {
    console.error('❌ Database gagal tersambung:', err.message);
  });

module.exports = pool;
