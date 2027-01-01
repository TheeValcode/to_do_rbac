import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backup = process.argv[2];
if (!backup) throw new Error('Usage: npm run db:restore --workspace server -- /absolute/path/to/backup.db');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const databasePath = path.resolve(root, process.env.DATABASE_PATH || 'data/dev.db');
const backupPath = path.resolve(backup);
if (!fs.existsSync(backupPath)) throw new Error(`Backup does not exist: ${backupPath}`);
fs.copyFileSync(backupPath, databasePath);
console.log(`Database restored from ${backupPath}`);
