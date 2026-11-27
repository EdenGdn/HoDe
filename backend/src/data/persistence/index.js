import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { env } from '../../config/env.js';
import { createFileAdapter } from './file.js';
import { createMongoAdapter } from './mongo.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** MONGODB_URI definido -> MongoDB; si no, archivo JSON local. */
export function createPersistence() {
  if (env.mongoUri) return createMongoAdapter({ uri: env.mongoUri, dbName: env.mongoDb });
  /* Fuera de src/ para que node --watch no reinicie al guardar. */
  const dir = env.dataDir || join(__dirname, '..', '..', '..', '.data');
  return createFileAdapter(dir);
}
