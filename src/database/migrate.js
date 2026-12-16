import { initDatabase, closeDatabase } from './index.js';
import { config } from '../config.js';

const db = initDatabase(config.databasePath);
const tables = db
  .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
  .all()
  .map((r) => r.name);

console.log(`[MEBIUS DB] Migration complete: ${config.databasePath}`);
console.log(`[MEBIUS DB] Tables (${tables.length}): ${tables.join(', ')}`);
closeDatabase();
