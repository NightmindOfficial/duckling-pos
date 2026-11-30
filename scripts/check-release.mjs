import { readFile } from 'node:fs/promises';
const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const root = JSON.parse(await read('package.json'));
if (!/^\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?$/.test(root.version))
  throw new Error('Invalid semantic version');
for (const name of [
  'apps/server/package.json',
  'apps/web/package.json',
  'packages/contracts/package.json',
]) {
  if (JSON.parse(await read(name)).version !== root.version)
    throw new Error(`Version mismatch: ${name}`);
}
for (const [name, needle] of [
  ['apps/operations/pubspec.yaml', `version: ${root.version}+`],
  ['packages/contracts/src/version.ts', `'${root.version}'`],
  ['compose.yaml', `duckling-pos:${root.version}`],
  ['compose.local.yaml', `duckling-pos:${root.version}`],
  ['CHANGELOG.md', `[${root.version}]`],
])
  if (!(await read(name)).includes(needle)) throw new Error(`Version mismatch: ${name}`);
for (const name of [
  'LICENSE',
  'README.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'docs/operations.md',
  'packages/contracts/generated/openapi.json',
  'apps/operations/lib/core/generated/models.g.dart',
])
  await read(name);
if (
  JSON.parse(await read('packages/contracts/generated/openapi.json')).info.version !== root.version
)
  throw new Error('Regenerate OpenAPI for the release version.');
console.info(`Release ${root.version}: versions and required artifacts match.`);
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== `v${root.version}`)
  throw new Error('Git tag and product version must match.');
