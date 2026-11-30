import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import unzipper from 'unzipper';
import Database from 'better-sqlite3';
import { acquireDataLock } from './lock.js';

export async function restore(archivePath: string, dataDir: string) {
  const destination = path.resolve(dataDir);
  if (destination === path.parse(destination).root)
    throw new Error('A filesystem root cannot be a data directory.');
  let release: () => Promise<void>;
  try {
    release = await acquireDataLock(destination);
  } catch {
    throw new Error('Stop the Duckling server before restoring. After a crash, wait 30 seconds.');
  }
  const staging = path.join(destination, `.restore-${randomUUID()}`);
  try {
    const archive = await unzipper.Open.file(path.resolve(archivePath));
    if (archive.files.reduce((n, f) => n + f.uncompressedSize, 0) > 512 * 1024 * 1024)
      throw new Error('Backup exceeds the 512 MiB restore limit.');
    const names = new Set<string>();
    for (const file of archive.files) {
      if (file.type === 'Directory' && file.path === 'media/') continue;
      if (
        !/^(duckling\.db|manifest\.json|media\/[a-f0-9-]+\.(png|jpg|webp|svg))$/.test(file.path) ||
        names.has(file.path)
      )
        throw new Error('Backup contains an invalid or duplicate path.');
      names.add(file.path);
    }
    if (!names.has('duckling.db') || !names.has('manifest.json'))
      throw new Error('Not a Duckling backup.');
    const manifest = JSON.parse(
      (await archive.files.find((f) => f.path === 'manifest.json')!.buffer()).toString(),
    );
    if (manifest.format !== 1) throw new Error('Unsupported backup format.');
    await mkdir(path.join(staging, 'media'), { recursive: true });
    let actualBytes = 0;
    for (const file of archive.files) {
      if (file.type === 'Directory' || file.path === 'manifest.json') continue;
      const bytes = await file.buffer();
      actualBytes += bytes.length;
      if (actualBytes > 512 * 1024 * 1024)
        throw new Error('Expanded backup exceeds the restore limit.');
      await writeFile(path.join(staging, file.path), bytes);
    }
    const db = new Database(path.join(staging, 'duckling.db'));
    try {
      if (db.pragma('integrity_check', { simple: true }) !== 'ok')
        throw new Error('Backup database is corrupt.');
      const supportedMigrations = new Set(
        readdirSync(fileURLToPath(new URL('../migrations/', import.meta.url))).filter((name) =>
          name.endsWith('.sql'),
        ),
      );
      const migrations = db.prepare('SELECT name FROM migrations').all() as { name: string }[];
      if (
        !migrations.some((m) => m.name === '0001_initial.sql') ||
        migrations.some((m) => !supportedMigrations.has(m.name))
      )
        throw new Error('Backup has an unsupported schema.');
      db.prepare('SELECT id FROM orders LIMIT 1').all();
    } finally {
      db.close();
    }
    const previous = path.join(destination, `recovery-${Date.now()}`);
    await mkdir(previous, { recursive: true });
    const moved: string[] = [],
      installed: string[] = [];
    try {
      for (const name of [
        'duckling.db',
        'duckling.db-wal',
        'duckling.db-shm',
        'media',
        '.setup-code',
      ]) {
        if (existsSync(path.join(destination, name))) {
          await rename(path.join(destination, name), path.join(previous, name));
          moved.push(name);
        }
      }
      for (const name of ['duckling.db', 'media']) {
        await rename(path.join(staging, name), path.join(destination, name));
        installed.push(name);
      }
    } catch (error) {
      for (const name of installed)
        await rm(path.join(destination, name), { recursive: true, force: true });
      for (const name of moved)
        await rename(path.join(previous, name), path.join(destination, name));
      throw error;
    }
    return { dataDir: destination, previous };
  } finally {
    await rm(staging, { recursive: true, force: true });
    await release();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [archivePath, dataDir] = process.argv.slice(2);
  if (!archivePath || !dataDir) throw new Error('Usage: restore <backup.zip> <data-directory>');
  console.info(await restore(archivePath, dataDir));
}
