import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../src/database.js';
import { seedSuperAdmin } from '../src/seed-super-admin.js';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const databasePath = path.resolve(serverRoot, process.env.DATABASE_PATH || 'data/dev.db');
const db = openDatabase(databasePath);
const seedResult = seedSuperAdmin(db);
db.close();
console.log(`SQLite database initialized at ${databasePath}`);
if (seedResult.created) console.log(`Seeded super admin: ${seedResult.email}`);
