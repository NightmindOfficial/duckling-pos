import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { compare, productVersion, root, version } from './release/common.mjs';

const next = version(process.argv[2] ?? '').value,
  previous = await productVersion();
if (compare(next, previous) <= 0) throw new Error('Choose a version newer than the current one.');
const files = [
  'package.json',
  'package-lock.json',
  'apps/server/package.json',
  'apps/web/package.json',
  'packages/contracts/package.json',
  'packages/contracts/src/version.ts',
  'apps/operations/pubspec.yaml',
  'compose.build.yaml',
  'README.md',
];
const changes = [];
for (const file of files) {
  const target = path.join(root, file),
    original = await readFile(target, 'utf8');
  let content = original.replaceAll(previous, next);
  if (file === 'README.md')
    content = content.replaceAll(previous.replaceAll('-', '--'), next.replaceAll('-', '--'));
  if (file.endsWith('pubspec.yaml'))
    content = content.replace(
      /^(version: .+)\+(\d+)$/m,
      (_, line, build) => `${line}+${Number(build) + 1}`,
    );
  changes.push([target, content]);
}
const changelog = path.join(root, 'CHANGELOG.md'),
  original = await readFile(changelog, 'utf8');
const day = new Date().toISOString().slice(0, 10);
changes.push([
  changelog,
  original.replace(
    /(?=^## \[)/m,
    `## [${next}] - ${day}\n\n### Changed\n\n- TODO: describe the release.\n\n`,
  ),
]);
for (const [target, content] of changes) await writeFile(target, content);
console.info(
  `${previous} → ${next}. Write the changelog, then run npm run contracts and dart format apps/operations/lib/core/generated.`,
);
