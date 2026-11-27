import { readFile, writeFile, rename, mkdir } from 'fs/promises';
import { join } from 'path';

/** Adaptador de archivo JSON: para desarrollo local y pruebas. En Render gratis el disco es efímero. */
export function createFileAdapter(dir) {
  const file = join(dir, 'data.json');
  return {
    kind: 'file',
    label: file,
    async init() { await mkdir(dir, { recursive: true }); },
    async load() {
      try { return JSON.parse(await readFile(file, 'utf-8')); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    },
    async save(snapshot) {
      const tmp = file + '.tmp';
      await writeFile(tmp, JSON.stringify(snapshot), { encoding: 'utf-8', mode: 0o600 });
      await rename(tmp, file); /* escritura atómica */
    },
    async ping() { return true; },
    async close() {}
  };
}
