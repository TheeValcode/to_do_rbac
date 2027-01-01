import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../src/database.js';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const databasePath = path.resolve(serverRoot, process.env.DATABASE_PATH || 'data/dev.db');
const db = openDatabase(databasePath);
db.close();
console.log(`SQLite database initialized at ${databasePath}`);
