import { appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { compare, git, notes, productVersion, read, ships, version } from './common.mjs';

export function policy(current, previous, changed, { requireBump = true } = {}) {
  if (compare(current, previous) < 0) throw new Error('Product versions cannot go backwards.');
  if (requireBump && changed.some(ships) && compare(current, previous) <= 0)
    throw new Error(
      'Shipped code/configuration changed: increase the version and update CHANGELOG.md.',
    );
}
export async function metadata({
  target = process.env.CI_TARGET_BRANCH,
  base = process.env.CI_BASE_SHA,
  command = git,
} = {}) {
  const current = await productVersion();
  const integration = ['dev', 'development'].includes(target);
  notes(await read('CHANGELOG.md'), current);
  const tags = command('tag', '--list', 'v*').split('\n').filter(Boolean);
  // The initial, untagged release can still receive its pre-publication fixes.
  // Once release history exists, shipped changes require the usual version bump.
  const requireBump = !integration && tags.length > 0;
  if (base && /^[a-f0-9]{40}$/.test(base) && !/^0+$/.test(base)) {
    if (command('ls-tree', '--name-only', base, 'package.json')) {
      const previous = JSON.parse(command('show', `${base}:package.json`)).version;
      policy(current, previous, command('diff', '--name-only', base, 'HEAD').split('\n'), {
        requireBump,
      });
    }
  }
  const ancestors = new Set(command('tag', '--merged', 'HEAD', '--list', 'v*').split('\n'));
  for (const tag of tags.filter((tag) => ancestors.has(tag))) {
    try {
      version(tag.slice(1));
    } catch {
      continue;
    }
    if (compare(current, tag.slice(1)) < 0) throw new Error(`Version is older than ${tag}.`);
  }
  const tag = `v${current}`;
  let release = !integration;
  if (tags.includes(tag) && !integration) {
    const commit = command('rev-list', '-n', '1', tag);
    if (!ancestors.has(tag))
      throw new Error('Version tag belongs to another history. Use a new version.');
    if (commit !== command('rev-parse', 'HEAD')) {
      policy(current, current, command('diff', '--name-only', commit, 'HEAD').split('\n'));
      release = false; // Documentation/tooling after an existing release needs no new publication.
    }
  }
  return { version: current, tag, release, prerelease: version(current).prerelease.length > 0 };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await metadata();
  console.info(data);
  if (process.env.GITHUB_OUTPUT)
    await appendFile(
      process.env.GITHUB_OUTPUT,
      Object.entries(data)
        .map(([key, value]) => `${key}=${value}\n`)
        .join(''),
    );
}
