import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';

let root = process.cwd();
while (path.dirname(root) !== root) {
  if (
    existsSync(path.join(root, 'package.json')) &&
    JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).name === 'duckling-pos'
  )
    break;
  root = path.dirname(root);
}
// npm workspaces use the package directory as cwd; load the repository's .env too.
const { config } = await import('dotenv');
config({ path: path.join(root, '.env'), quiet: true });
const production = process.env.NODE_ENV === 'production';
if (
  production &&
  (!process.env.PUBLIC_ORIGIN?.startsWith('https://') ||
    process.env.COOKIE_SECURE !== 'true' ||
    !process.env.SOURCE_URL)
)
  throw new Error(
    'Production requires HTTPS PUBLIC_ORIGIN, COOKIE_SECURE=true and SOURCE_URL for this exact release.',
  );
const { app } = await createApp({
  root,
  dataDir: path.resolve(root, process.env.DATA_DIR ?? 'data'),
  origin: process.env.PUBLIC_ORIGIN,
  secureCookie: process.env.COOKIE_SECURE === 'true',
  logger: true,
  sourceUrl: process.env.SOURCE_URL ?? '/source.zip',
  trustProxy: process.env.TRUST_PROXY === '1' ? 1 : false,
  updates: {
    repository: process.env.UPDATE_REPOSITORY || process.env.DUCKLING_IMAGE_REPOSITORY,
    channel: process.env.UPDATE_CHANNEL,
    enabled: process.env.UPDATE_CHECKS_ENABLED !== 'false',
    distribution: process.env.DUCKLING_DISTRIBUTION === 'docker' ? 'docker' : 'source',
  },
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    void app.close().then(() => process.exit(0));
  });
await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 3000) });
