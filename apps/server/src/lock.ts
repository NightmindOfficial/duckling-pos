import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import lockfile from 'proper-lockfile';

export const lockOptions = (dir: string) => ({
  lockfilePath: path.join(dir, '.running'),
  stale: 30000,
  update: 10000,
  realpath: true,
});
export async function acquireDataLock(dir: string) {
  await mkdir(dir, { recursive: true });
  try {
    return await lockfile.lock(dir, lockOptions(dir));
  } catch {
    throw new Error(
      'Another Duckling process owns this data directory. After a crash, wait 30 seconds for the lock to expire.',
    );
  }
}
