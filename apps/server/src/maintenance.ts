import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Store } from './db.js';
import { acquireDataLock } from './lock.js';
import { backup } from './backup.js';

/** Called with the OLD image, after stopping the server, before any new migrations. */
export async function beforeUpdate(dataDir: string) {
  const directory = path.resolve(dataDir);
  if (!existsSync(path.join(directory, 'duckling.db')))
    throw new Error('Existing database not found; refusing to initialize another installation.');
  const release = await acquireDataLock(directory);
  let store: Store | undefined;
  try {
    store = new Store(directory); // Deliberately do not migrate.
    const active = store.sqlite
      .prepare(
        "SELECT count(*) AS n FROM orders WHERE json_extract(data,'$.status') NOT IN ('completed','cancelled','rejected') OR json_extract(data,'$.status') IS NULL",
      )
      .get() as { n: number };
    if (active.n)
      throw new Error(`${active.n} unfinished order(s). Finish or cancel them before updating.`);
    return await backup(store);
  } finally {
    store?.sqlite.close();
    await release();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== 'before-update')
    throw new Error('Usage: maintenance.js before-update /data');
  console.info(await beforeUpdate(process.argv[3] ?? '/data'));
}
