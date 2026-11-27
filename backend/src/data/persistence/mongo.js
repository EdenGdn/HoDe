import { MongoClient } from 'mongodb';

/* Colecciones de documentos con `id` numérico propio. */
const ID_COLLECTIONS = [
  'users', 'workers', 'reviews', 'notifications', 'hirings', 'payments',
  'chats', 'services', 'insuranceRequests', 'supportTickets', 'clientNeeds', 'needResponses'
];
/* Estructuras que no son listas de documentos con id: se guardan como un documento cada una. */
const META_KEYS = ['workerAnalytics', 'notificationQueue', 'sequences'];

/**
 * Adaptador MongoDB.
 * El servidor mantiene los datos en memoria y este adaptador los refleja en MongoDB de forma
 * incremental: solo escribe los documentos que cambiaron o se eliminaron desde el último guardado.
 * Pensado para UNA instancia del servidor (plan gratuito de Render). Para varias instancias habría
 * que migrar el store a consultas asíncronas directas (ver docs/PENDIENTE.md).
 */
export function createMongoAdapter({ uri, dbName }) {
  let client = null;
  let database = null;
  const lastDocs = new Map(); /* colección -> Map(_id -> JSON) del último estado guardado */

  const col = (name) => database.collection(name);

  function remember(name, entries) {
    lastDocs.set(name, new Map(entries));
  }

  async function syncCollection(name, entries) {
    /* entries: Array<[_id, doc]> */
    const previous = lastDocs.get(name) || new Map();
    const next = new Map();
    const ops = [];
    for (const [id, doc] of entries) {
      const json = JSON.stringify(doc);
      next.set(id, json);
      if (previous.get(id) !== json) {
        ops.push({ replaceOne: { filter: { _id: id }, replacement: { ...doc, _id: id }, upsert: true } });
      }
    }
    for (const id of previous.keys()) {
      if (!next.has(id)) ops.push({ deleteOne: { filter: { _id: id } } });
    }
    if (ops.length) await col(name).bulkWrite(ops, { ordered: false });
    lastDocs.set(name, next); /* solo tras éxito */
  }

  return {
    kind: 'mongo',
    get label() { return `MongoDB (${dbName})`; },

    async init() {
      client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000, maxPoolSize: 5, appName: 'hode' });
      await client.connect();
      database = client.db(dbName);
      /* Las sesiones caducadas se eliminan solas. */
      await col('refreshTokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    },

    async load() {
      const snapshot = {};
      let total = 0;
      for (const name of ID_COLLECTIONS) {
        const docs = await col(name).find({}).sort({ _id: 1 }).toArray();
        total += docs.length;
        snapshot[name] = docs.map(({ _id, ...rest }) => rest);
        remember(name, docs.map(({ _id, ...rest }) => [_id, JSON.stringify(rest)]).map(([id, j]) => [id, j]));
      }
      for (const key of META_KEYS) {
        const doc = await col('meta').findOne({ _id: key });
        if (doc) { snapshot[key] = doc.value; total += 1; }
        remember(`meta:${key}`, doc ? [[key, JSON.stringify(doc.value)]] : []);
      }
      const tokens = await col('refreshTokens').find({}).toArray();
      snapshot.refreshTokens = tokens.map((t) => ({ hash: t._id, userId: t.userId, expiresAt: t.expiresAt.getTime() }));
      remember('refreshTokens', tokens.map((t) => [t._id, JSON.stringify({ userId: t.userId, expiresAt: t.expiresAt.getTime() })]));
      return total === 0 && tokens.length === 0 ? null : snapshot;
    },

    async save(snapshot) {
      for (const name of ID_COLLECTIONS) {
        const items = snapshot[name] || [];
        await syncCollection(name, items.map((item) => [item.id, item]));
      }
      for (const key of META_KEYS) {
        if (snapshot[key] === undefined) continue;
        const json = JSON.stringify(snapshot[key]);
        const previous = lastDocs.get(`meta:${key}`);
        if (!previous || previous.get(key) !== json) {
          await col('meta').replaceOne({ _id: key }, { _id: key, value: snapshot[key] }, { upsert: true });
          lastDocs.set(`meta:${key}`, new Map([[key, json]]));
        }
      }
      /* Sesiones: _id = hash del token; expiresAt como Date para el índice TTL. */
      const tokenDocs = [];
      for (const t of snapshot.refreshTokens || []) {
        tokenDocs.push([t.hash, { userId: t.userId, expiresAt: t.expiresAt }]);
      }
      const prev = lastDocs.get('refreshTokens') || new Map();
      const next = new Map();
      const ops = [];
      for (const [id, doc] of tokenDocs) {
        const json = JSON.stringify(doc);
        next.set(id, json);
        if (prev.get(id) !== json) {
          ops.push({ replaceOne: { filter: { _id: id }, replacement: { _id: id, userId: doc.userId, expiresAt: new Date(doc.expiresAt) }, upsert: true } });
        }
      }
      for (const id of prev.keys()) if (!next.has(id)) ops.push({ deleteOne: { filter: { _id: id } } });
      if (ops.length) await col('refreshTokens').bulkWrite(ops, { ordered: false });
      lastDocs.set('refreshTokens', next);
    },

    async ping() {
      try { await database.command({ ping: 1 }); return true; } catch (_) { return false; }
    },

    async close() { if (client) await client.close(); }
  };
}
