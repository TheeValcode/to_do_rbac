import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function openDatabase(databasePath) {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

export function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  const migrationDir = path.join(serverRoot, 'migrations');
  const migrations = fs.readdirSync(migrationDir).filter((file) => file.endsWith('.sql')).sort();
  for (const file of migrations) {
    if (db.prepare('SELECT version FROM schema_migrations WHERE version=?').get(file)) continue;
    const sql = fs.readFileSync(path.join(migrationDir, file), 'utf8');
    db.transaction(() => { db.exec(sql); db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(file); })();
  }
}
