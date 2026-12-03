// CI only: all containers and volumes have unique, disposable names.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { productVersion } from './release/common.mjs';
const image = process.argv[2];
if (!/^duckling-ci:(amd64|arm64)$/.test(image ?? ''))
  throw new Error('Expected the isolated CI image.');
const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const prefix = `duckling-smoke-${randomUUID()}`,
  volume = `${prefix}-data`,
  restored = `${prefix}-restored`;
const containers = [],
  volumes = [volume, restored];
try {
  for (const name of volumes)
    docker('volume', 'create', '--label', 'dev.duckling.test=smoke', name);
  const container = `${prefix}-app`;
  containers.push(container);
  docker(
    'run',
    '-d',
    '--name',
    container,
    '--read-only',
    '--tmpfs',
    '/tmp',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges:true',
    '-v',
    `${volume}:/data`,
    '-p',
    '127.0.0.1::3000',
    '-e',
    'NODE_ENV=development',
    '-e',
    'COOKIE_SECURE=false',
    '-e',
    'PUBLIC_ORIGIN=http://localhost:8080',
    image,
  );
  let origin;
  const ready = async (phase) => {
    // Docker can assign a different ephemeral host port when this container restarts.
    const port = docker('port', container, '3000/tcp').split(':').at(-1);
    origin = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 45; i++) {
      try {
        if ((await fetch(`${origin}/health`, { signal: AbortSignal.timeout(2000) })).ok) return;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error(`Image did not become healthy after ${phase} (${origin}).`);
  };
  await ready('startup');
  const info = await (await fetch(`${origin}/api/v1/info`)).json();
  if (info.version !== (await productVersion()) || !info.setupRequired)
    throw new Error('Wrong image version/setup state.');
  for (const route of ['/', '/operations/', '/operations/main.dart.js', '/source.zip']) {
    const response = await fetch(origin + route);
    if (!response.ok) throw new Error(`Image route failed: ${route}`);
    await response.arrayBuffer();
  }
  const code = docker('exec', container, 'cat', '/data/.setup-code');
  const setup = await fetch(`${origin}/api/v1/setup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-duckling-request': '1' },
    body: JSON.stringify({
      code,
      username: 'smoke-owner',
      password: 'isolated-image-smoke-password',
    }),
  });
  if (!setup.ok) throw new Error('Image setup failed.');
  await setup.arrayBuffer();
  docker('stop', container);
  const backup = docker(
    'run',
    '--rm',
    '--read-only',
    '--tmpfs',
    '/tmp',
    '--network',
    'none',
    '-v',
    `${volume}:/data`,
    '--entrypoint',
    'node',
    image,
    'apps/server/dist/maintenance.js',
    'before-update',
    '/data',
  );
  if (!backup.startsWith('/data/backups/') || !backup.endsWith('.zip'))
    throw new Error('No pre-update backup.');
  const relative = backup.slice('/data/'.length);
  docker(
    'run',
    '--rm',
    '--network',
    'none',
    '-v',
    `${volume}:/previous:ro`,
    '-v',
    `${restored}:/data`,
    '--entrypoint',
    'node',
    image,
    'apps/server/dist/restore.js',
    `/previous/${relative}`,
    '/data',
    '--in-place',
  );
  docker(
    'run',
    '--rm',
    '--network',
    'none',
    '-v',
    `${restored}:/data`,
    '--entrypoint',
    'node',
    image,
    '-e',
    'const D=require("better-sqlite3");const d=new D("/data/duckling.db");if(d.prepare("SELECT count(*) AS n FROM users").get().n!==1)throw Error("Restore lost owner");d.close()',
  );
  docker('start', container);
  await ready('persistent restart');
  if ((await (await fetch(`${origin}/api/v1/info`)).json()).setupRequired)
    throw new Error('Restart lost persistent data.');
  // Render both shipped deployment files with the actual Compose implementation.
  execFileSync('docker', ['compose', '-f', 'compose.yaml', 'config', '--quiet'], {
    env: { ...process.env, DOMAIN: 'coffee.example.com' },
    stdio: 'pipe',
  });
  execFileSync('docker', ['compose', '-f', 'compose.local.yaml', 'config', '--quiet'], {
    stdio: 'pipe',
  });
  console.info(
    `Image ${image}: web, setup, offline backup, restore and persistent restart passed.`,
  );
} catch (error) {
  for (const name of containers) {
    try {
      console.error(docker('logs', '--tail', '30', name));
    } catch {}
  }
  throw error;
} finally {
  for (const name of containers) {
    if (!name.startsWith(prefix)) throw new Error('Unexpected test container.');
    try {
      docker('rm', '-f', name);
    } catch {}
  }
  for (const name of volumes) {
    if (!name.startsWith(prefix)) throw new Error('Unexpected test volume.');
    try {
      docker('volume', 'rm', name);
    } catch {}
  }
}
