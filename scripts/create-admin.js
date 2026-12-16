import bcrypt from 'bcryptjs';
import { initDatabase, closeDatabase } from '../src/database/index.js';
import { adminRepo } from '../src/database/repositories.js';

const args = process.argv.slice(2);

if (args[0] === '--hash-only') {
  const pw = args[1];
  if (!pw || pw.length < 8) {
    console.error('Usage: node scripts/create-admin.js --hash-only "<min 8 chars>"');
    process.exit(1);
  }
  const hash = await bcrypt.hash(pw, 12);
  console.log(hash);
  process.exit(0);
}

const username = (args[0] || '').trim();
const password = args[1] || '';

if (!username || password.length < 8) {
  console.error('Usage: node scripts/create-admin.js <username> <password_min_8_chars>');
  console.error('   or: node scripts/create-admin.js --hash-only "<password>"');
  process.exit(1);
}

const db = initDatabase();
const hash = await bcrypt.hash(password, 12);
const existing = adminRepo.findByUsername(username);
if (existing) {
  adminRepo.updatePassword(existing.id, hash);
  console.log(`[MEBIUS] Updated password hash for admin "${username}".`);
} else {
  db.prepare(`INSERT INTO admin_users (username, password_hash, role, must_change_password) VALUES (?, ?, 'superadmin', 0)`).run(username, hash);
  console.log(`[MEBIUS] Created admin "${username}".`);
}
closeDatabase();
