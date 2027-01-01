import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const databasePath = path.resolve(root, process.env.DATABASE_PATH || 'data/dev.db');
const backupDir = path.resolve(root, process.env.BACKUP_DIR || 'backups');
fs.mkdirSync(backupDir, { recursive: true });
const destination = path.join(backupDir, `todo-rbac-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
fs.copyFileSync(databasePath, destination);
console.log(`Database backup created at ${destination}`);
