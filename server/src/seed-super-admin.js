import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

export function seedSuperAdmin(db, env = process.env) {
  const existing = db.prepare("SELECT id FROM users WHERE role='SUPER_ADMIN' LIMIT 1").get();
  if (existing) return { created: false, reason: 'already-exists' };

  const email = env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) return { created: false, reason: 'missing-environment-values' };
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('SUPER_ADMIN_EMAIL must be a valid email address.');
  if (password.length < 8) throw new Error('SUPER_ADMIN_PASSWORD must be at least 8 characters.');

  const userId = crypto.randomUUID();
  const passwordHash = bcrypt.hashSync(password, 12);
  db.prepare("INSERT INTO users (id,name,email,password_hash,role,must_set_password,email_verified_at) VALUES (?,?,?,?,?,0,datetime('now'))").run(userId, 'Super Admin', email, passwordHash, 'SUPER_ADMIN');
  return { created: true, email };
}
