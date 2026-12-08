import { createWriteStream } from 'node:fs';
import { readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(new URL('../apps/server/package.json', import.meta.url));
const { ZipFile } = require('yazl');
const root = fileURLToPath(new URL('..', import.meta.url));
const excluded = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.dart_tool',
  '.gradle',
  '.kotlin',
  '.cxx',
  'data',
  'coverage',
  'test-results',
  'playwright-report',
  '.idea',
  '.vscode',
]);
const dirs = new Set([
  'apps',
  'packages',
  'scripts',
  'tests',
  'docs',
  'assets',
  'deploy',
  '.github',
]);
const excludedPaths = new Set(['docs/branding', 'docs/GITHUB_SETUP.md']);
const roots = new Set([
  'package.json',
  'package-lock.json',
  'tsconfig.base.json',
  'tsconfig.e2e.json',
  'README.md',
  'LICENSE',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'NOTICE',
  '.gitignore',
  '.gitattributes',
  '.editorconfig',
  '.env.example',
  '.dockerignore',
  'Dockerfile',
  'compose.yaml',
  'compose.local.yaml',
  'compose.build.yaml',
  'CODE_OF_CONDUCT.md',
  'playwright.config.ts',
  '.prettierrc.json',
  '.prettierignore',
]);
await mkdir(path.join(root, 'dist'), { recursive: true });
const output = createWriteStream(path.join(root, 'dist/source.zip'));
const archive = new ZipFile();
const finished = new Promise((resolve, reject) => {
  output.on('close', resolve);
  output.on('error', reject);
  archive.on('error', reject);
});
archive.outputStream.pipe(output);
async function add(dir, relative = '') {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (
      item.isSymbolicLink() ||
      excluded.has(item.name) ||
      item.name.startsWith('.flutter-plugins') ||
      item.name === '.DS_Store'
    )
      continue;
    const name = relative ? `${relative}/${item.name}` : item.name;
    if (excludedPaths.has(name)) continue;
    if (!relative && !roots.has(item.name) && !dirs.has(item.name)) continue;
    if (item.name.startsWith('.env') && item.name !== '.env.example') continue;
    if (
      ['local.properties', 'key.properties'].includes(item.name) ||
      /\.(jks|keystore|p12|apk|aab)$/.test(item.name)
    )
      continue;
    if (
      /\.(db|log|zip|sqlite)(-|$)/.test(item.name) ||
      item.name === '.setup-code' ||
      item.name === '.running'
    )
      continue;
    if (item.isDirectory()) await add(path.join(dir, item.name), name);
    else archive.addFile(path.join(dir, item.name), name);
  }
}
await add(root);
archive.end();
await finished;
console.info('Created dist/source.zip (source only, no data or secrets).');
