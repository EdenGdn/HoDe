/* Copia un data.json (modo archivo) a MongoDB.
   Uso:  MONGODB_URI="mongodb+srv://..." [MONGODB_DB=hode] [DATA_DIR=ruta] node scripts/migrate-file-to-mongo.mjs [--force]
   Por seguridad no escribe si MongoDB ya tiene datos, salvo que uses --force. */
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createFileAdapter } from '../src/data/persistence/file.js';
import { createMongoAdapter } from '../src/data/persistence/mongo.js';

const uri = process.env.MONGODB_URI;
if (!uri) { console.error('Falta MONGODB_URI'); process.exit(1); }
const dir = process.env.DATA_DIR || join(dirname(fileURLToPath(import.meta.url)), '..', '.data');
const force = process.argv.includes('--force');

const file = createFileAdapter(dir);
await file.init();
const snapshot = await file.load();
if (!snapshot) { console.error(`No hay datos en ${file.label}`); process.exit(1); }

const mongo = createMongoAdapter({ uri, dbName: process.env.MONGODB_DB || 'hode' });
await mongo.init();
const existing = await mongo.load();
if (existing && !force) {
  console.error('MongoDB ya contiene datos. Usa --force para sobrescribir (borra lo que no esté en el archivo).');
  await mongo.close(); process.exit(1);
}
await mongo.save(snapshot);
console.log(`Migrados: ${(snapshot.users || []).length} usuarios, ${(snapshot.workers || []).length} profesionales, ${(snapshot.hirings || []).length} contrataciones, ${(snapshot.chats || []).length} chats.`);
await mongo.close();
