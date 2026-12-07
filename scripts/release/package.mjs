import { createRequire } from 'node:module';
import { createWriteStream } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  git,
  imageName,
  notes,
  productVersion,
  read,
  repository,
  root,
  version,
} from './common.mjs';
const require = createRequire(new URL('../../apps/server/package.json', import.meta.url));
const { ZipFile } = require('yazl');
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function zip(target, files) {
  const archive = new ZipFile(),
    output = createWriteStream(target);
  const done = new Promise((resolve, reject) => {
    output.on('close', resolve);
    output.on('error', reject);
    archive.on('error', reject);
  });
  archive.outputStream.on('error', (error) => output.destroy(error)).pipe(output);
  for (const [name, content] of files) archive.addBuffer(Buffer.from(content), name);
  archive.end();
  await done;
}
export async function packageRelease(repo) {
  repository(repo);
  const current = await productVersion(),
    commit = process.env.GITHUB_SHA ?? git('rev-parse', 'HEAD');
  if (!/^[a-f0-9]{40}$/.test(commit) || commit !== git('rev-parse', 'HEAD'))
    throw new Error('Release commit differs from checkout.');
  if (process.env.CI === 'true' && git('status', '--porcelain'))
    throw new Error('CI packaging requires a clean checkout.');
  const directory = path.join(root, 'dist/releases', current);
  await mkdir(directory, { recursive: true });
  const channel = version(current).prerelease.length ? 'preview' : 'stable';
  const image = `${imageName(repo)}:${channel}`;
  const replacements = (text) => text.replaceAll('ghcr.io/owner/repository:preview', image);
  const files = new Map([
    ['compose.yaml', replacements(await read('compose.yaml'))],
    ['compose.local.yaml', replacements(await read('compose.local.yaml'))],
    ['env.example', await read('deploy/.env.example')],
    ['Caddyfile', await read('deploy/Caddyfile')],
    ['update.sh', await read('deploy/update.sh')],
    [
      'RELEASE-NOTES.md',
      `# Duckling POS ${current}\n\n${notes(await read('CHANGELOG.md'), current)}\n\nImage: \`${imageName(repo)}:${current}\` (linux/amd64 and linux/arm64).\n\nInstallation and updates: https://github.com/${repo}/blob/v${current}/docs/operations.md\n`,
    ],
  ]);
  const install = new Map(
    [...files].map(([name, content]) => [
      name === 'Caddyfile' ? 'deploy/Caddyfile' : name === 'env.example' ? '.env.example' : name,
      content,
    ]),
  );
  install.set('LICENSE', await read('LICENSE'));
  install.set('NOTICE', await read('NOTICE'));
  install.set(
    'README.md',
    `# Duckling POS ${current}\n\nCopy .env.example to .env once; keep your own .env on updates.\n\nLocal evaluation:\n\n    docker compose -f compose.local.yaml up -d --wait\n\nHTTPS (set DOMAIN first; ports 80/443 must be reachable):\n\n    docker compose up -d --wait\n\nRead the first-run setup code with docker compose logs app (add -f compose.local.yaml for local mode).\n\nUpdates: finish orders, create a backup, then use the Docker UI's pull/redeploy or docker compose pull followed by docker compose up -d --wait. Preserve the project name and data volume. Never use down -v.\n\nOptional guarded Linux host updater: sh update.sh YOUR_EXISTING_PROJECT --apply\nFor local mode: DUCKLING_COMPOSE_FILE=compose.local.yaml sh update.sh YOUR_EXISTING_PROJECT --apply\n\nFull guide: https://github.com/${repo}/blob/v${current}/docs/operations.md\n`,
  );
  const sourceName = `duckling-pos-${current}-source.zip`,
    deploymentName = `duckling-pos-${current}-deployment.zip`;
  for (const [name, content] of files) await writeFile(path.join(directory, name), content);
  await copyFile(path.join(root, 'dist/source.zip'), path.join(directory, sourceName));
  await zip(path.join(directory, deploymentName), install);
  const manifest = {
    schema: 1,
    product: 'duckling-pos',
    version: current,
    commit,
    repository: repo,
    ci: process.env.CI === 'true',
    image: `${imageName(repo)}:${current}`,
    channel,
    files: {},
  };
  for (const name of [...files.keys(), sourceName, deploymentName].sort()) {
    const bytes = await readFile(path.join(directory, name));
    manifest.files[name] = { sha256: digest(bytes), size: bytes.length };
  }
  await writeFile(
    path.join(directory, 'release-manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
  );
  const sums = [];
  for (const name of [...Object.keys(manifest.files), 'release-manifest.json'].sort())
    sums.push(`${digest(await readFile(path.join(directory, name)))}  ${name}`);
  await writeFile(path.join(directory, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
  await verify(directory, { version: current, commit, repository: repo });
  console.info(`Packaged ${current} for ${repo} in ${directory}. No publication performed.`);
  return directory;
}
export async function verify(directory, expected) {
  const manifest = JSON.parse(
    await readFile(path.join(directory, 'release-manifest.json'), 'utf8'),
  );
  if (manifest.schema !== 1 || manifest.product !== 'duckling-pos')
    throw new Error('Unknown release manifest.');
  const channel = version(manifest.version).prerelease.length ? 'preview' : 'stable';
  if (
    manifest.channel !== channel ||
    manifest.image !== `${imageName(manifest.repository)}:${manifest.version}`
  )
    throw new Error('Release image/channel mismatch.');
  for (const [key, value] of Object.entries(expected))
    if (manifest[key] !== value) throw new Error(`Release ${key} mismatch.`);
  const required = [
    'compose.yaml',
    'compose.local.yaml',
    'env.example',
    'Caddyfile',
    'update.sh',
    'RELEASE-NOTES.md',
    `duckling-pos-${manifest.version}-source.zip`,
    `duckling-pos-${manifest.version}-deployment.zip`,
  ].sort();
  if (JSON.stringify(Object.keys(manifest.files).sort()) !== JSON.stringify(required))
    throw new Error('Unexpected manifest file list.');
  const names = [...required, 'release-manifest.json', 'SHA256SUMS.txt'].sort();
  if (JSON.stringify((await readdir(directory)).sort()) !== JSON.stringify(names))
    throw new Error('Unexpected release assets.');
  const checksums = [];
  for (const name of [...required, 'release-manifest.json'].sort()) {
    const bytes = await readFile(path.join(directory, name)),
      sha256 = digest(bytes);
    if (
      name !== 'release-manifest.json' &&
      (manifest.files[name].sha256 !== sha256 || manifest.files[name].size !== bytes.length)
    )
      throw new Error(`Artifact integrity failed: ${name}`);
    checksums.push(`${sha256}  ${name}`);
  }
  if (
    (await readFile(path.join(directory, 'SHA256SUMS.txt'), 'utf8')) !==
    checksums.join('\n') + '\n'
  )
    throw new Error('Checksum file mismatch.');
  const unzipper = require('unzipper');
  for (const name of [
    required.find((n) => n.endsWith('-source.zip')),
    required.find((n) => n.endsWith('-deployment.zip')),
  ]) {
    const archive = await unzipper.Open.file(path.join(directory, name));
    const paths = new Set();
    for (const entry of archive.files) {
      if (
        paths.has(entry.path) ||
        entry.path.startsWith('/') ||
        entry.path.includes('\\') ||
        entry.path
          .split('/')
          .some((part) => ['..', '.git', 'node_modules', 'data'].includes(part)) ||
        /(?:^|\/)\.env$|\.(db|sqlite)(?:-|$)|\.(apk|aab|p12|keystore|jks)$|(?:^|\/)key\.properties$/.test(
          entry.path,
        )
      )
        throw new Error('Unsafe/private archive entry.');
      paths.add(entry.path);
    }
    if (!paths.has('LICENSE') || !paths.has('NOTICE'))
      throw new Error('Missing licensing material.');
    if (name.endsWith('-source.zip')) {
      const pkg = JSON.parse(
        (await archive.files.find((entry) => entry.path === 'package.json')?.buffer()).toString(),
      );
      if (pkg.version !== manifest.version) throw new Error('Source version mismatch.');
    } else if (!paths.has('compose.yaml') || !paths.has('.env.example') || !paths.has('update.sh'))
      throw new Error('Incomplete deployment package.');
  }
  return { manifest, names };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const index = process.argv.indexOf('--repository');
  await packageRelease(index >= 0 ? process.argv[index + 1] : process.env.GITHUB_REPOSITORY);
}
