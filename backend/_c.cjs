require("dotenv").config();
const mysql = require("mysql2/promise");
(async () => { const c = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
const [u] = await c.query("SELECT COUNT(*) n FROM users WHERE email LIKE 'uji.%@example.com'"); const [p] = await c.query("SELECT COUNT(*) n FROM pesanan WHERE pembeli_id IS NOT NULL AND pembeli LIKE 'Pembeli%'");
console.log("akun uji tersisa:", u[0].n, "| pesanan uji tersisa:", p[0].n); await c.end(); })();
