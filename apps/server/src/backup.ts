import { ZipFile } from 'yazl';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Store } from './db.js';

export async function backup(store: Store) {
  const folder = path.join(store.dir, 'backups');
  await mkdir(folder, { recursive: true });
  const basename = `duckling-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
  const dbPath = path.join(folder, `${basename}.db`),
    target = path.join(folder, `${basename}.zip`);
  await store.sqlite.backup(dbPath);
  const media = await readdir(path.join(store.dir, 'media'), { withFileTypes: true });
  try {
    await new Promise<void>((resolve, reject) => {
      const output = createWriteStream(target),
        archive = new ZipFile();
      output.on('close', resolve);
      output.on('error', reject);
      archive.on('error', reject);
      archive.outputStream.on('error', reject).pipe(output);
      archive.addFile(dbPath, 'duckling.db');
      for (const file of media)
        if (file.isFile() && /^[a-f0-9-]+\.(png|jpg|webp|svg)$/.test(file.name))
          archive.addFile(path.join(store.dir, 'media', file.name), `media/${file.name}`);
      archive.addBuffer(
        Buffer.from(JSON.stringify({ format: 1, createdAt: new Date().toISOString() })),
        'manifest.json',
      );
      archive.end();
    });
  } finally {
    await rm(dbPath, { force: true });
  }
  const files = await readdir(folder, { withFileTypes: true });
  const threshold = Date.now() - 7 * 86400000;
  const { stat } = await import('node:fs/promises');
  for (const file of files) {
    if (!file.isFile() || !/^(duckling-|before-).+\.(zip|db)$/.test(file.name)) continue;
    const filename = path.join(folder, file.name);
    if ((await stat(filename)).mtimeMs < threshold) await rm(filename);
  }
  store.sqlite
    .prepare(
      'INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    )
    .run('last-backup', new Date().toISOString());
  return target;
}
