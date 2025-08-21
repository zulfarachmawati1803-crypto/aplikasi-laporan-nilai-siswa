
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '..', 'data.db');
const schemaPath = path.join(__dirname, '..', 'schema.sql');

const db = new sqlite3.Database(dbPath);
const schema = fs.readFileSync(schemaPath, 'utf8');

db.exec(schema, (err) => {
  if (err) { console.error('Schema error:', err); process.exit(1); }
  const bcrypt = require('bcryptjs');
  const adminPass = bcrypt.hashSync('123456', 10);
  const guruPass = bcrypt.hashSync('guru123', 10);
  db.run("INSERT OR IGNORE INTO users(username,password_hash,role,nama) VALUES (?,?,?,?)",
    ['admin', adminPass, 'admin', 'Administrator']);
  db.run("INSERT OR IGNORE INTO users(username,password_hash,role,nama) VALUES (?,?,?,?)",
    ['guru', guruPass, 'guru', 'Guru']);
  console.log('Database initialized at', dbPath);
  db.close();
});
